// Offline provisioning only: no registration endpoint, no default accounts or password arguments.
import { sql } from 'kysely';
import { createDatabase } from '../infrastructure/database/database.client.js';
import { AuthService, isRole, type Role } from './auth.service.js';
import type { Kysely } from 'kysely';

async function main() {
  const expected = process.argv[2];
  if (
    !expected ||
    process.argv.length !== 3 ||
    !/^[a-zA-Z0-9_]{1,63}$/.test(expected) ||
    process.stdin.isTTY
  )
    throw new Error(
      'Read protected JSON from stdin; pass exact target database name.',
    );
  let input = '';
  for await (const chunk of process.stdin) {
    input += chunk.toString();
    if (Buffer.byteLength(input) > 4096)
      throw new Error('Provision input exceeds limit.');
  }
  const body: unknown = JSON.parse(input);
  if (
    !body ||
    typeof body !== 'object' ||
    !('email' in body) ||
    typeof body.email !== 'string' ||
    !('password' in body) ||
    typeof body.password !== 'string' ||
    !('roles' in body) ||
    !Array.isArray(body.roles) ||
    !body.roles.every(isRole)
  )
    throw new Error('Invalid account input.');
  if (/(?:sample|example)@|@local\.test$/i.test(body.email))
    throw new Error('Use a real account, not a SAMPLE identity.');
  const db = createDatabase();
  try {
    const result = await sql<{
      name: string;
    }>`select current_database() as name`.execute(db);
    if (result.rows[0]?.name !== expected)
      throw new Error('Target database mismatch.');
    const account = await new AuthService(db as Kysely<unknown>).provision(
      body.email,
      body.password,
      body.roles as Role[],
    );
    // Never echo account credentials or password-derived material.
    console.log(
      JSON.stringify({
        status: 'ACCOUNT_CREATED',
        id: account.id,
        roles: account.roles,
      }),
    );
  } finally {
    await db.destroy();
  }
}
main().catch(() => {
  console.error(
    'Account provisioning failed; check protected input, target identity, schema, role privileges, and duplicate account. No account was overwritten.',
  );
  process.exitCode = 1;
});
