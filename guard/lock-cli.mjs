import { addressPattern, check, decimalHeight, hostedOrigin, lookup, readDocument } from './io.mjs';
import { approve, capture, defaults, evaluate, supported, timestamp, validateLock } from './lock.mjs';
import { directReader } from './direct-rpc.mjs';

const flags = {
  capture: [
    'fields',
    'block',
    'direct-rpc',
    'finality',
    'max-age',
    'minimum-level',
    'on-unknown',
    'on-unsupported',
  ],
  observe: ['fields', 'block', 'direct-rpc'],
  approve: ['digest'],
  validate: [],
  check: ['block', 'as-of', 'evidence', 'direct-rpc'],
};
const usage =
  'Usage: blockvellum-guard lock capture REPORT|ADDRESS... | approve CAPTURE --digest SHA256 | validate LOCK | check LOCK [--block NUMBER] [--as-of UTC] [--evidence REPORT...] [--direct-rpc] | observe ADDRESS';
function argumentsFor(command, args) {
  check(Object.hasOwn(flags, command), usage);
  const positional = [],
    options = { evidence: [] };
  for (let i = 0; i < args.length; i++) {
    const value = args[i];
    if (!value.startsWith('--')) {
      positional.push(value);
      continue;
    }
    const key = value.slice(2);
    check(
      flags[command].includes(key) && (key === 'evidence' || !Object.hasOwn(options, key)),
      'Unknown or repeated option',
    );
    if (key === 'direct-rpc') {
      options[key] = true;
      continue;
    }
    const next = args[++i];
    check(next && !next.startsWith('--'), 'Missing option value');
    if (key === 'evidence') options.evidence.push(next);
    else options[key] = next;
  }
  check(positional.length >= 1 && positional.length <= (command === 'capture' ? 12 : 1), usage);
  check(
    options.evidence.length <= 12 && !(options.evidence.length && options['direct-rpc']),
    'Choose up to twelve evidence files or direct RPC',
  );
  check(
    [...options.evidence, ...positional].filter((path) => path === '-').length <= 1,
    'Standard input can only supply one document',
  );
  return { positional, options };
}
export async function runLock(args) {
  const [command, ...rest] = args;
  const { positional, options } = argumentsFor(command, rest);
  const first = positional[0];
  if (command === 'validate') {
    const lock = validateLock(await readDocument(first));
    return {
      data: { valid: true, version: lock.version, dependencies: lock.dependencies.length },
      exitCode: 0,
    };
  }
  if (command === 'approve') return { data: approve(await readDocument(first), options.digest), exitCode: 0 };
  const block = options.block === undefined ? undefined : Number(decimalHeight(options.block));
  const signal = AbortSignal.timeout(45000);
  const direct = options['direct-rpc'] ? directReader(signal) : null;
  const acquire = (address, fields) =>
    direct
      ? direct(address, block, fields)
      : lookup('inspect', address, [options.block ?? 'finalized'], signal);
  if (command === 'capture' || command === 'observe') {
    const fields = options.fields?.split(',');
    if (fields)
      check(
        fields.length && new Set(fields).size === fields.length && fields.every((f) => supported.includes(f)),
        'Pick supported distinct capture fields',
      );
    if (command === 'observe') {
      check(addressPattern.test(first), 'Provide an address to observe');
      return { data: await acquire(first, fields ?? supported), exitCode: 0 };
    }
    const policy = { ...defaults };
    if (options.finality) policy.requiredFinality = options.finality;
    if (options['max-age']) policy.maxAgeSeconds = Number(decimalHeight(options['max-age']));
    if (options['minimum-level'])
      policy.minimumVerificationLevel = Number(decimalHeight(options['minimum-level']));
    if (options['on-unknown']) policy.onUnknown = options['on-unknown'];
    if (options['on-unsupported']) policy.onUnsupported = options['on-unsupported'];
    const reports = [];
    for (const input of positional) {
      if (addressPattern.test(input)) reports.push(await acquire(input, fields ?? supported));
      else {
        check(
          !direct && block === undefined,
          'Use a local report as recorded or acquire the address at a block',
        );
        reports.push(await readDocument(input));
      }
    }
    return { data: capture(reports, policy, fields), exitCode: 0 };
  }
  const lock = validateLock(await readDocument(first));
  const reference = options['as-of'];
  if (reference !== undefined)
    check(
      block !== undefined && Number.isFinite(timestamp(reference)),
      'An explicit UTC reference clock requires historical mode',
    );
  const reports = [];
  if (options.evidence.length) {
    for (const filename of options.evidence) {
      try {
        reports.push(await readDocument(filename));
      } catch {
        reports.push(null);
      }
    }
  } else {
    const acquired = lock.dependencies.filter(dep => dep.chainId === 8453 && Object.keys(dep.expect).some(field => supported.includes(field)));
    if (acquired.length && !direct) hostedOrigin();
    for (const dep of acquired) {
      try {
        reports.push(await acquire(dep.address, Object.keys(dep.expect)));
      } catch {
        reports.push({ unavailableFor: { address: dep.address, chainId: dep.chainId } });
      }
    }
  }
  const data = evaluate(lock, reports, { block, asOf: reference ?? new Date().toISOString() });
  return { data, exitCode: data.exitCode };
}
