import { OpsDashboard } from '../../ops-dashboard';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ run?: string }>;
}) {
  const { run } = await searchParams;
  const runId =
    typeof run === 'string' &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(run)
      ? run
      : undefined;
  return <OpsDashboard view="experiments" runId={runId} />;
}
