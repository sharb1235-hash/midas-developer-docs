#!/usr/bin/env node
import { createReadStream } from 'node:fs';
import { parseArgs } from 'node:util';
import { verifyAccountProof } from './verify.mjs';
import { compareReviewedIdentity } from './continuity.mjs';

const usage = 'Usage: blockvellum-proof FILE|- --root STATE_ROOT (--address ADDRESS [--slot WORD ...] | --review APPROVAL_FILE)';
const maxBytes = 2 * 1024 * 1024;

async function readJson(path) {
  const stream = path === '-' ? process.stdin : createReadStream(path);
  const parts = [];
  let bytes = 0;
  for await (const chunk of stream) {
    const buffer = Buffer.from(chunk);
    bytes += buffer.length;
    if (bytes > maxBytes) throw new Error('Proof package exceeded 2 MiB');
    parts.push(buffer);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

async function main() {
  let args;
  try {
    args = parseArgs({ allowPositionals: true, options: { root: { type: 'string' }, address: { type: 'string' }, slot: { type: 'string', multiple: true }, review: { type: 'string' }, help: { type: 'boolean' } } });
  } catch {
    console.error(usage);
    process.exitCode = 2;
    return;
  }
  if (args.values.help && process.argv.length === 3) { console.log(usage); return; }
  const [path] = args.positionals;
  const { root, address, slot = [], help, review } = args.values;
  if (!path || args.positionals.length !== 1 || !root || help || (review ? address || slot.length || review === '-' : !address)) {
    console.error(usage);
    process.exitCode = 2;
    return;
  }
  try {
    const input = await readJson(path);
    if (review) {
      const result = compareReviewedIdentity(root, await readJson(review), input);
      console.log(JSON.stringify(result));
      process.exitCode = result.status === 'identity-matched' ? 0 : result.status === 'identity-changed' ? 1 : 3;
      return;
    }
    const result = verifyAccountProof(root, address, slot, input?.proof ?? input);
    console.log(JSON.stringify({ status: 'verified-under-supplied-root', stateRoot: root.toLowerCase(), ...result }));
  } catch {
    console.error('Proof failed under the supplied root or uses an unsupported format.');
    process.exitCode = 1;
  }
}

await main();
