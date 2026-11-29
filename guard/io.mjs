import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

export const addressPattern = /^0x[0-9a-f]{40}$/i;
export const hashPattern = /^0x[0-9a-f]{64}$/i;
export const digestPattern = /^[0-9a-f]{64}$/;
export const heightPattern = /^(0|[1-9][0-9]{0,14})$/;
export function check(condition, reason) {
  if (!condition) throw Error(reason);
}
export function canonical(value, depth = 0) {
  check(depth < 80, 'JSON nesting limit exceeded');
  if (Array.isArray(value)) return '[' + value.map((item) => canonical(item, depth + 1)).join(',') + ']';
  if (value && typeof value === 'object') {
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((key) => JSON.stringify(key) + ':' + canonical(value[key], depth + 1))
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(value);
}
export function digest(value) {
  return createHash('sha256').update(canonical(value)).digest('hex');
}
export async function readJson(stream) {
  let size = 0;
  const chunks = [];
  for await (const chunk of stream) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    check(size <= 2 * 1024 * 1024, 'Document exceeds 2 MiB');
    chunks.push(bytes);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export const readDocument = (filename) =>
  readJson(filename === '-' ? process.stdin : createReadStream(filename));
export function verifyDocument(view) {
  const report = view?.report ?? view?.response ?? view;
  check(
    report && typeof report === 'object' && digestPattern.test(report.resultDigest),
    'Expected an evidence envelope',
  );
  const { resultDigest, ...payload } = report;
  check(digest(payload) === resultDigest, 'Evidence digest mismatch');
  return report;
}
export function decimalHeight(value) {
  check(typeof value === 'string' && heightPattern.test(value), 'Specify a decimal Base block');
  return value;
}
export function hostedOrigin() {
  const raw = process.env.BLOCKVELLUM_ORIGIN;
  const message = 'Set BLOCKVELLUM_ORIGIN to an explicit HTTPS API origin';
  check(typeof raw === 'string' && URL.canParse(raw), message);
  const origin = new URL(raw);
  check(
    origin.origin === raw && origin.protocol === 'https:' && !origin.username && !origin.password,
    message,
  );
  return origin.origin;
}
export async function lookup(command, target, blocks = [], signal) {
  let path;
  if (command === 'report') {
    check(typeof target === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(target), 'Invalid report ID');
    path = '/v1/reports/' + target;
  } else {
    check(typeof target === 'string' && addressPattern.test(target), 'Enter a contract address');
    if (command === 'inspect') {
      const block = blocks.length
        ? blocks[0] === 'finalized'
          ? 'finalized'
          : decimalHeight(blocks[0])
        : undefined;
      path = '/v1/explorer/' + target + (block ? '?block=' + block : '');
    } else {
      check(
        command === 'diff' && Number(decimalHeight(blocks[0])) < Number(decimalHeight(blocks[1])),
        'Earlier block must precede later block',
      );
      path = '/v1/diff/' + target + '?from=' + blocks[0] + '&to=' + blocks[1];
    }
  }
  const origin = hostedOrigin();
  const timeout = AbortSignal.timeout(15000);
  const response = await fetch(origin + path, {
    redirect: 'error',
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    headers: { accept: 'application/json' },
  });
  check(
    response.ok && response.headers.get('content-type')?.includes('application/json') && response.body,
    'Evidence unavailable (' + response.status + ')',
  );
  const report = verifyDocument(await readJson(response.body));
  if (command !== 'report') {
    check(
      report.normalizedInput?.chainId === 8453 &&
        report.normalizedInput.address?.toLowerCase() === target.toLowerCase(),
      'Evidence subject mismatch',
    );
    check(
      report.serviceId === (command === 'inspect' ? 'contract' : 'contract-diff'),
      'Unexpected report type',
    );
    if (command === 'inspect' && blocks.length) {
      if (blocks[0] === 'finalized')
        check(report.result.block.finality === 'finalized', 'Finalized head unavailable');
      else check(report.result.block.number === Number(blocks[0]), 'Observation block mismatch');
    }
    if (command === 'diff')
      check(
        report.result.previous.block.number === Number(blocks[0]) &&
          report.result.current.block.number === Number(blocks[1]),
        'Comparison blocks mismatch',
      );
  }
  return report;
}
