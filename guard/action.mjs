import { appendFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { lookup, assertExpected } from './cli.mjs';
import { runLock } from './lock-cli.mjs';

async function insideWorkspace(file) {
  const root = await realpath(process.env.GITHUB_WORKSPACE);
  if (isAbsolute(file)) throw Error('Supply a repository-relative path');
  const path = await realpath(resolve(root, file));
  const location = relative(root, path);
  if (!location || location === '..' || location.startsWith('..' + sep) || isAbsolute(location))
    throw Error('File is outside the workspace');
  return path;
}
try {
  const {
    INPUT_ADDRESS: address,
    INPUT_BLOCK: block,
    INPUT_CODE: code,
    INPUT_IMPLEMENTATION: implementation,
  } = process.env;
  if (process.env.INPUT_LOCKFILE) {
    const options = ['check', await insideWorkspace(process.env.INPUT_LOCKFILE)];
    if (block) options.push('--block', block);
    if (process.env.INPUT_AS_OF) options.push('--as-of', process.env.INPUT_AS_OF);
    const files = (process.env.INPUT_EVIDENCE ?? '')
      .split(/\r?\n/)
      .map((file) => file.trim())
      .filter(Boolean);
    if (files.length > 12) throw Error('At most twelve evidence files are supported');
    for (const file of files) options.push('--evidence', await insideWorkspace(file));
    if (process.env.INPUT_DIRECT_RPC === 'true') options.push('--direct-rpc');
    const { data, exitCode } = await runLock(options);
    console.log(JSON.stringify(data, null, 2));
    if (process.env.GITHUB_OUTPUT)
      await appendFile(
        process.env.GITHUB_OUTPUT,
        'digest=' + data.lockDigest + '\nstatus=' + data.status + '\nblocking=' + data.blocking + '\n',
      );
    process.exitCode = exitCode;
  } else {
    const record = await lookup('inspect', address, [block]);
    const result = assertExpected(record, { address, block, code, implementation });
    console.log(JSON.stringify(result));
    if (process.env.GITHUB_OUTPUT)
      await appendFile(process.env.GITHUB_OUTPUT, 'digest=' + result.digest + '\n');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
