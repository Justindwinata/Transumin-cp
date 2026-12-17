import {
  Controller,
  Get,
  Header,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SaxesParser } from 'saxes';

const source = 'https://www.bmkg.go.id/alerts/nowcast/id/rss.xml';
const detailPattern =
  /^https:\/\/www\.bmkg\.go\.id\/alerts\/nowcast\/id\/[A-Z0-9]+_alert\.xml$/;
const region = /(?:Jakarta|Jawa Barat|Banten|Bodetabek)\b/i;
const intervalMs = 120_000;

function readRecords(xml: string, path: string[], only: string[]) {
  const parser = new SaxesParser();
  const stack: string[] = [];
  const rows: Record<string, string>[] = [];
  const parent = path.join('/');
  let matched = false;
  parser.on('doctype', () => {
    throw new Error('DTD is not supported');
  });
  parser.on('opentag', ({ name }) => {
    stack.push(name);
    const current = stack.join('/');
    if (current === path.slice(0, -1).join('/')) matched = true;
    if (current === parent) {
      matched = true;
      rows.push({});
    }
  });
  const append = (text: string) => {
    const key = stack.at(-1) ?? '';
    const row = rows.at(-1);
    if (row && only.includes(key) && stack.slice(0, -1).join('/') === parent)
      row[key] = (row[key] ?? '') + text;
  };
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', () => {
    stack.pop();
  });
  parser.write(xml).close();
  if (!matched) throw new Error('Unexpected BMKG format');
  return rows;
}

async function readXml(url: string, fetcher: typeof fetch) {
  const response = await fetcher(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok || !response.body)
    throw new Error('BMKG response unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let xml = '';
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) return xml + decoder.decode();
      bytes += chunk.value.byteLength;
      if (bytes > 512 * 1024)
        throw new Error('BMKG payload exceeded its limit');
      xml += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function loadBmkgNowcast(fetcher = fetch, now = Date.now()) {
  const feed = await readXml(source, fetcher);
  const channel = readRecords(feed, ['rss', 'channel'], ['lastBuildDate'])[0];
  const updated = Date.parse(channel?.lastBuildDate ?? '');
  if (
    !Number.isFinite(updated) ||
    updated < now - 30 * 60_000 ||
    updated > now + 5 * 60_000
  )
    throw new Error('BMKG feed timestamp outside freshness window');
  const entries = readRecords(
    feed,
    ['rss', 'channel', 'item'],
    ['title', 'link'],
  )
    .map((item) => ({
      title: item.title?.trim() ?? '',
      link: item.link?.trim() ?? '',
    }))
    .filter((item) => region.test(item.title) && detailPattern.test(item.link));
  const details = await Promise.all(
    [...new Set(entries.map((item) => item.link))]
      .slice(0, 12)
      .map(async (url) => {
        const xml = await readXml(url, fetcher);
        const alert = readRecords(
          xml,
          ['alert'],
          ['status', 'msgType', 'scope'],
        )[0];
        if (
          alert?.status?.trim() !== 'Actual' ||
          !['Alert', 'Update'].includes(alert?.msgType?.trim() ?? '') ||
          alert?.scope?.trim() !== 'Public'
        )
          return [];
        return readRecords(
          xml,
          ['alert', 'info'],
          ['headline', 'effective', 'expires'],
        ).flatMap((info) => {
          const headline = info.headline?.trim();
          const effective = Date.parse(info.effective ?? '');
          const expires = Date.parse(info.expires ?? '');
          if (
            !headline ||
            !Number.isFinite(effective) ||
            !Number.isFinite(expires) ||
            expires <= now ||
            expires <= effective
          )
            return [];
          return [
            {
              headline,
              url,
              effective: new Date(effective).toISOString(),
              expires: new Date(expires).toISOString(),
            },
          ];
        });
      }),
  );
  return {
    updated_at: new Date(updated).toISOString(),
    alerts: details.flat(),
  };
}

@Controller('weather-alerts')
export class BmkgWeatherController {
  private current?: Promise<Awaited<ReturnType<typeof loadBmkgNowcast>>>;
  private nextCheck = 0;

  @Get()
  @Header('Cache-Control', 'no-store')
  async list() {
    const now = Date.now();
    if (!this.current || now >= this.nextCheck) {
      this.nextCheck = now + intervalMs;
      this.current = loadBmkgNowcast();
    }
    try {
      const data = await this.current;
      return {
        data: {
          ...data,
          alerts: data.alerts.filter(
            (alert) => Date.parse(alert.expires) > Date.now(),
          ),
        },
      };
    } catch {
      throw new ServiceUnavailableException(
        'Peringatan dini BMKG belum dapat diperiksa.',
      );
    }
  }
}
