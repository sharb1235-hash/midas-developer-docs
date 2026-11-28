import schema from './lock.schema.json' with { type: 'json' };
import {
  addressPattern,
  canonical,
  check,
  digest,
  digestPattern,
  hashPattern,
  verifyDocument,
} from './io.mjs';

export const methodology = 'blockvellum-lock/1.0.0';
export const defaults = Object.freeze({
  maxAgeSeconds: 86400,
  requiredFinality: 'finalized',
  minimumVerificationLevel: 1,
  onUnknown: 'fail',
  onUnsupported: 'fail',
});
export const supported = [
  'runtimeCodeHash',
  'implementationAddress',
  'implementationCodeHash',
  'adminAddress',
  'ownerAddress',
];
const slotField = {
  implementationAddress: 'implementationSlot',
  adminAddress: 'adminSlot',
  ownerAddress: 'owner',
};
const finalities = ['canonical-at-read', 'safe', 'finalized'];
const outcomes = ['PASS', 'UNSUPPORTED', 'UNKNOWN', 'DRIFT'];
const reportMethods = new Set(['base-rpc/1.0.0', 'base-rpc/1.1.0', 'guard-direct-rpc/1.0.0']);
const lower = (value) => (typeof value === 'string' ? value.toLowerCase() : value);
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj ?? {}, key);
const isAddress = (value) => typeof value === 'string' && addressPattern.test(value);
const isHash = (value) => typeof value === 'string' && hashPattern.test(value);
export function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value))
    return NaN;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 19) !== value.slice(0, 19))
    return NaN;
  return parsed;
}

// The distributed schema is also the CLI validator's source of structural rules.
function matches(rule, value) {
  if (rule.$ref) return matches(schema.$defs[rule.$ref.slice(8)], value);
  if (rule.anyOf) return rule.anyOf.some((option) => matches(option, value));
  if (own(rule, 'const')) return value === rule.const;
  if (rule.enum && !rule.enum.includes(value)) return false;
  switch (rule.type) {
    case 'object': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
      const keys = Object.keys(value);
      return (
        keys.length >= (rule.minProperties ?? 0) &&
        rule.required.every((key) => own(value, key)) &&
        keys.every((key) => own(rule.properties, key) && matches(rule.properties[key], value[key]))
      );
    }
    case 'array':
      return (
        Array.isArray(value) &&
        value.length >= rule.minItems &&
        value.length <= rule.maxItems &&
        (!rule.uniqueItems || new Set(value.map((item) => canonical(item))).size === value.length) &&
        value.every((item) => matches(rule.items, item))
      );
    case 'string':
      return (
        typeof value === 'string' &&
        value.length >= (rule.minLength ?? 0) &&
        value.length <= (rule.maxLength ?? Infinity) &&
        (!rule.pattern || new RegExp(rule.pattern).test(value)) &&
        (!rule.format || Number.isFinite(timestamp(value)))
      );
    case 'integer':
      return Number.isSafeInteger(value) && value >= rule.minimum && value <= rule.maximum;
    case 'null':
      return value === null;
    default:
      return false;
  }
}
export function validateLock(lock) {
  check(matches(schema, lock), 'Invalid Lock v1 manifest or policy; compare with lock.schema.json');
  const subjects = lock.dependencies.map((dep) => dep.chainId + '/' + lower(dep.address));
  check(new Set(subjects).size === subjects.length, 'Duplicate contract on the same chain');
  for (const dep of lock.dependencies) {
    const members = dep.expect.multisigOwners;
    if (members) {
      check(new Set(members.map(lower)).size === members.length, 'Duplicate multisignature member');
      if (dep.expect.multisigThreshold)
        check(dep.expect.multisigThreshold <= members.length, 'Threshold exceeds expected members');
    }
  }
  return lock;
}
function anchored(view) {
  const report = verifyDocument(view);
  const { normalizedInput: input, result, evidence } = report;
  check(
    report.serviceId === 'contract' &&
      ['ok', 'partial'].includes(report.status) &&
      reportMethods.has(report.methodology),
    'Unrecognized contract snapshot methodology',
  );
  check(
    input?.chainId === 8453 && isAddress(input.address) && lower(input.address) === lower(result?.address),
    'Contract or chain identity disagrees',
  );
  const block = result.block;
  check(
    Number.isSafeInteger(block?.number) &&
      block.number >= 0 &&
      isHash(block.hash) &&
      finalities.includes(block.finality),
    'Missing block identity or finality',
  );
  check(
    typeof input.block === 'number'
      ? input.block === block.number && block.finality === 'canonical-at-read'
      : ['safe', 'finalized'].includes(input.block) && input.block === block.finality,
    'Requested and returned block differ',
  );
  check(
    Number.isFinite(timestamp(report.observedAt)) &&
      timestamp(block.timestamp) <= timestamp(report.observedAt),
    'Invalid observation or block time',
  );
  check(Array.isArray(evidence) && evidence.length <= 256, 'Invalid evidence list');
  const source = report.methodology.startsWith('guard-direct-') ? 'developer-base-rpc' : 'operator-base-rpc';
  for (const fact of evidence) {
    const { id, retrievedAt, ...payload } = fact;
    check(
      digestPattern.test(id) && digest(payload) === id && fact.sourceId === source,
      'Unrecognized or inconsistent field evidence',
    );
    check(
      fact.chainId === input.chainId &&
        fact.blockNumber === block.number &&
        lower(fact.blockHash) === lower(block.hash) &&
        fact.finality === block.finality,
      'Evidence block identity disagrees',
    );
    check(
      timestamp(retrievedAt) >= timestamp(block.timestamp) &&
        timestamp(retrievedAt) <= timestamp(report.observedAt),
      'Invalid field retrieval time',
    );
  }
  return report;
}
function atAddress(report, method, subject) {
  return report.evidence.filter((fact) => fact.method === method && lower(fact.address) === lower(subject));
}
function readSlot(report, key) {
  const field = slotField[key];
  if (!own(report.result.fields, field) || report.result.unavailableFields?.includes(field)) return null;
  const subject = report.result.address;
  const value = lower(report.result.fields[field]);
  const facts = atAddress(report, key === 'ownerAddress' ? 'eth_call' : 'eth_getStorageAt', subject).filter(
    (f) => f.value?.field === field,
  );
  if (!facts.length || !facts.every((f) => own(f.value, 'observed') && lower(f.value.observed) === value))
    return null;
  if (!isAddress(value) && !(value === null && key !== 'ownerAddress')) return null;
  if (key !== 'ownerAddress' && value === '0x' + '0'.repeat(40)) return null;
  return { value, facts };
}
function readField(report, key) {
  if (own(slotField, key)) return readSlot(report, key);
  const result = report.result;
  const implementation = key === 'implementationCodeHash';
  if (implementation && report.methodology === 'base-rpc/1.0.0') return null;
  const slot = implementation ? readSlot(report, 'implementationAddress') : null;
  if (
    implementation &&
    (!slot?.value ||
      !own(result.fields, 'implementationCodeHash') ||
      result.unavailableFields?.includes('implementationCodeHash'))
  )
    return null;
  const value = lower(implementation ? result.fields.implementationCodeHash : result.codeHash);
  const exists = implementation ? true : result.codeExists;
  if (exists !== true || !isHash(value)) {
    if (implementation || exists !== false || value !== null) return null;
  }
  const facts = atAddress(report, 'eth_getCode', implementation ? slot.value : result.address);
  if (
    !facts.length ||
    !facts.every(
      (f) => f.value?.codeExists === exists && own(f.value, 'codeHash') && lower(f.value.codeHash) === value,
    )
  )
    return null;
  return { value, facts: [...(slot?.facts ?? []), ...facts] };
}
export function capture(views, policy = defaults, fields) {
  check(views.length >= 1 && views.length <= 12, 'Capture one to twelve dependencies');
  if (fields)
    check(
      fields.length && new Set(fields).size === fields.length && fields.every((f) => supported.includes(f)),
      'Pick supported distinct capture fields',
    );
  const dependencies = views
    .map((view) => {
      const report = anchored(view);
      const expect = {};
      for (const key of fields ?? supported) {
        const observed = readField(report, key);
        if (observed && !(key === 'runtimeCodeHash' && observed.value === null)) expect[key] = observed.value;
        else check(!fields, 'Requested capture field unavailable: ' + key);
      }
      check(Object.keys(expect).length, 'No supported expectation could be captured');
      const block = report.result.block;
      return {
        chainId: 8453,
        address: lower(report.result.address),
        baseline: {
          blockNumber: block.number,
          blockHash: lower(block.hash),
          observedAt: report.observedAt,
          reportDigest: report.resultDigest,
        },
        expect,
      };
    })
    .sort((a, b) => (a.address < b.address ? -1 : a.address > b.address ? 1 : 0));
  const payload = {
    version: 1,
    state: 'captured',
    methodology,
    policy: { ...defaults, ...policy },
    dependencies,
  };
  const captured = { ...payload, captureDigest: digest(payload) };
  validateLock({ ...captured, state: 'approved' });
  return captured;
}
export function approve(captured, reviewedDigest) {
  const { captureDigest, ...payload } = captured;
  check(
    captured.state === 'captured' &&
      digestPattern.test(reviewedDigest) &&
      captureDigest === reviewedDigest &&
      digest(payload) === reviewedDigest,
    'Reviewed capture digest does not match',
  );
  return validateLock({ ...captured, state: 'approved' });
}
function currentEnough(date, asOf, maxSeconds) {
  const age = asOf - timestamp(date);
  return age >= 0 && age <= maxSeconds * 1000;
}
function qualified(report, dependency, policy, block, asOf) {
  if (block !== undefined && report.result.block.number !== block)
    return 'The requested historical block differs from the report.';
  const observed = report.result.block;
  if (
    observed.number === dependency.baseline.blockNumber &&
    lower(observed.hash) !== lower(dependency.baseline.blockHash)
  )
    return 'The recorded baseline and observation disagree on a block hash at the same height.';
  if (!currentEnough(report.observedAt, asOf, policy.maxAgeSeconds))
    return 'The observation is outside the permitted age window.';
  if (
    block === undefined &&
    (observed.number < dependency.baseline.blockNumber ||
      observed.finality !== 'finalized' ||
      report.normalizedInput.block !== 'finalized' ||
      !currentEnough(observed.timestamp, asOf, policy.maxAgeSeconds))
  )
    return 'A fresh finalized head is required for a current check.';
  if (finalities.indexOf(observed.finality) < finalities.indexOf(policy.requiredFinality))
    return 'The source did not establish the required finality.';
  if (policy.minimumVerificationLevel > 1)
    return 'The field has a level 1 RPC observation. Independent corroboration or a state proof is unavailable.';
  return null;
}
function worst(rows) {
  return outcomes[Math.max(...rows.map((row) => outcomes.indexOf(row.status)))];
}
export function evaluate(lock, views, { block, asOf }) {
  validateLock(lock);
  const time = timestamp(asOf);
  check(
    Number.isFinite(time) && (block === undefined || (Number.isSafeInteger(block) && block >= 0)),
    'Invalid evaluation clock or historical height',
  );
  const sources = views.map((view) => {
    const raw = view?.report ?? view?.response ?? view;
    const subject = raw?.normalizedInput ?? view?.unavailableFor;
    try {
      return { subject, report: anchored(view) };
    } catch {
      return { subject, report: null };
    }
  });
  const unresolved = sources.some(
    (source) =>
      !source.subject || !isAddress(source.subject.address) || !Number.isSafeInteger(source.subject.chainId),
  );
  const dependencies = lock.dependencies.map((dependency) => {
    const candidates = sources.filter(
      (source) =>
        source.subject?.chainId === dependency.chainId &&
        lower(source.subject.address) === lower(dependency.address),
    );
    const report = !unresolved && candidates.length === 1 ? candidates[0].report : null;
    const reason = report
      ? qualified(report, dependency, lock.policy, block, time)
      : 'Exactly one intact report for the requested contract and chain is required.';
    const fields = Object.entries(dependency.expect)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([field, expected]) => {
        const row = { field, expected, actual: null, evidence: [] };
        if (dependency.chainId !== 8453 || !supported.includes(field))
          return {
            ...row,
            status: 'UNSUPPORTED',
            explanation: 'This chain or assertion is outside the Lock v1 verifier scope.',
          };
        if (reason) return { ...row, status: 'UNKNOWN', explanation: reason };
        const observation = readField(report, field);
        if (!observation)
          return {
            ...row,
            status: 'UNKNOWN',
            explanation: 'Matching field-level evidence at the pinned block is missing or inconsistent.',
          };
        const evidence = observation.facts
          .map((f) => ({
            id: f.id,
            method: f.method,
            address: f.address,
            source: f.sourceId,
            retrievedAt: f.retrievedAt,
          }))
          .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        if (evidence.some((f) => !currentEnough(f.retrievedAt, time, lock.policy.maxAgeSeconds)))
          return {
            ...row,
            evidence,
            status: 'UNKNOWN',
            explanation: 'A required field observation is outside the permitted age window.',
          };
        const same = observation.value === lower(expected);
        return {
          ...row,
          actual: observation.value,
          evidence,
          status: same ? 'PASS' : 'DRIFT',
          explanation: same
            ? 'The observed value matches the approved expectation.'
            : 'The observed value contradicts the approved expectation.',
        };
      });
    return {
      address: dependency.address,
      chainId: dependency.chainId,
      status: worst(fields),
      reportDigest: report?.resultDigest ?? null,
      sourceMethodology: report?.methodology ?? null,
      observedAt: report?.observedAt ?? null,
      block: report?.result.block ?? null,
      fields,
    };
  });
  const fields = dependencies.flatMap((dependency) => dependency.fields);
  const status = worst(fields);
  const counts = Object.fromEntries(
    outcomes.map((outcome) => [outcome, fields.filter((f) => f.status === outcome).length]),
  );
  const exitCode = counts.DRIFT
    ? 1
    : counts.UNKNOWN && lock.policy.onUnknown === 'fail'
      ? 2
      : counts.UNSUPPORTED && lock.policy.onUnsupported === 'fail'
        ? 3
        : 0;
  return {
    methodology,
    lockDigest: digest(lock),
    mode: block === undefined ? 'current' : 'historical',
    requestedBlock: block ?? null,
    asOf,
    status,
    blocking: exitCode !== 0,
    exitCode,
    counts,
    dependencies,
  };
}
