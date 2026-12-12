/* eslint-disable no-console -- CLI script: console output is its user interface */
// Usage:
//   npm run migrate:owner -- --username=<github-login>            (dry run, changes nothing)
//   npm run migrate:owner -- --username=<github-login> --apply    (assigns ownerless data)
import { assignOwner } from '../src/lib/migrations/assignOwner';
import { disconnectDb } from '../src/db/mongoose';

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

async function main(): Promise<void> {
  const username = argValue('username')?.trim();
  const apply = process.argv.includes('--apply');
  if (!username) {
    console.error('Missing --username=<github-login>');
    process.exitCode = 1;
    return;
  }

  const result = await assignOwner({ username, apply });
  const mode = apply ? 'APPLY' : 'DRY RUN';
  console.log(`[${mode}] owner: ${result.username}`);
  console.log(`  goals:        ${result.pending.goals} without owner, ${result.changed.goals} changed`);
  console.log(`  weeklyPlans:  ${result.pending.weeklyPlans} without owner, ${result.changed.weeklyPlans} changed`);
  console.log(`  tasks:        ${result.pending.tasks} without owner, ${result.changed.tasks} changed`);
  if (!apply) {
    console.log('Nothing was changed. Re-run with --apply to assign these documents.');
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => disconnectDb());
