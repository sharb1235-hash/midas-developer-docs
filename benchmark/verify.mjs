import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const dataset = JSON.parse(await readFile(new URL('./cases.json', import.meta.url), 'utf8'));
const compare = (earlier, later) => {
  if (earlier === undefined || later === undefined) return 'unknown';
  return earlier?.toLowerCase() === later?.toLowerCase() ? 'unchanged' : 'changed';
};
const results = {};
for (const [group, cases] of Object.entries(dataset.groups)) {
  const summary = { contracts: cases.length, known: 0, correct: 0, unknown: 0, preservedUnknown: 0 };
  for (const { id, observations, expected } of cases) {
    const [atStart, atEnd] = observations;
    assert.deepEqual(observations.map(({ blockNumber, blockHash }) => ({ blockNumber, blockHash })), dataset.pins, id);
    const actual = {
      codeHash: compare(atStart.codeHash, atEnd.codeHash),
      implementation: compare(atStart.implementation, atEnd.implementation),
      admin: compare(atStart.admin, atEnd.admin),
      owner: compare(atStart.owner, atEnd.owner),
    };
    for (const [field, value] of Object.entries(expected)) {
      if (value === 'unknown') {
        summary.unknown++;
        if (actual[field] === value) summary.preservedUnknown++;
      } else {
        summary.known++;
        if (actual[field] === value) summary.correct++;
      }
    }
    assert.deepEqual(actual, expected, id);
  }
  results[group] = summary;
}
console.log(JSON.stringify({ version: dataset.version, chainId: dataset.chainId, rpcCalls: 0, results }, null, 2));
