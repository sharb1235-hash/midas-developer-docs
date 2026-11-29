#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import {
  addressPattern as address,
  hashPattern as code,
  decimalHeight as height,
  check,
  lookup,
  readDocument,
  verifyDocument,
} from './io.mjs';
import { runLock } from './lock-cli.mjs';

export { lookup, verifyDocument };
export function assertExpected(report, options) {
  check(
    report.serviceId === 'contract' &&
      report.normalizedInput?.chainId === 8453 &&
      report.result?.codeExists === true,
    'Expected a deployed Base contract snapshot',
  );
  check(options.code || options.implementation, 'Supply --code or --implementation');
  if (options.address)
    check(
      address.test(options.address) &&
        report.normalizedInput.address.toLowerCase() === options.address.toLowerCase(),
      'Contract address mismatch',
    );
  if (options.block) check(Number(height(options.block)) === report.result.block.number, 'Block mismatch');
  if (options.code)
    check(
      code.test(options.code) && report.result.codeHash?.toLowerCase() === options.code.toLowerCase(),
      'Runtime code hash unavailable or differs',
    );
  if (options.implementation)
    check(
      address.test(options.implementation) &&
        report.result.fields?.implementationSlot?.toLowerCase() === options.implementation.toLowerCase(),
      'Implementation slot unavailable or differs',
    );
  return { matches: true, chainId: 8453, block: report.result.block.number, digest: report.resultDigest };
}
async function main() {
  const [command, target, ...args] = process.argv.slice(2);
  if (command === 'lock') {
    try {
      const { data, exitCode } = await runLock(process.argv.slice(3));
      console.log(JSON.stringify(data, null, 2));
      process.exitCode = exitCode;
    } catch (error) {
      console.error(error.message);
      process.exitCode = 64;
    }
    return;
  }
  if (command === '--version') {
    console.log('1.1.1');
    return;
  }
  if (['inspect', 'diff', 'report'].includes(command)) {
    check(
      args.length === (command === 'diff' ? 2 : command === 'report' ? 0 : Math.min(1, args.length)),
      'Unexpected arguments',
    );
    return console.log(JSON.stringify(await lookup(command, target, args), null, 2));
  }
  check(
    (command === 'verify' || command === 'assert') && target,
    'Usage: blockvellum-guard inspect ADDRESS [BLOCK] | diff ADDRESS FROM TO | report ID | verify FILE | assert FILE --code HASH or --implementation ADDRESS',
  );
  const report = verifyDocument(await readDocument(target));
  if (command === 'verify') {
    check(!args.length, 'Unexpected arguments');
    return console.log(
      JSON.stringify({ valid: true, digest: report.resultDigest, scope: 'Envelope integrity' }),
    );
  }
  const options = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].slice(2);
    check(
      ['--address', '--block', '--code', '--implementation'].includes(args[i]) &&
        args[i + 1] &&
        !options[key],
      'Invalid assertion options',
    );
    options[key] = args[i + 1];
  }
  console.log(JSON.stringify(assertExpected(report, options)));
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
