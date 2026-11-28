import { runLock } from '../lock-cli.mjs';
import { fileURLToPath } from 'node:url';

const file = (name) => fileURLToPath(new URL(name, import.meta.url));
const args = process.argv.slice(2);
try {
  const { data, exitCode } = await runLock(
    args.length
      ? ['check', ...args]
      : [
          'check',
          file('blockvellum.lock.json'),
          '--block',
          '40000000',
          '--as-of',
          '2026-11-28T23:17:00Z',
          '--evidence',
          file('messenger-before.json'),
        ],
  );
  process.stdout.write(JSON.stringify(data) + '\n');
  process.exitCode = exitCode;
} catch {
  process.stderr.write('Invalid verification request.\n');
  process.exitCode = 64;
}
