import { z } from 'zod';
import { verifyAccountProof } from './verify.mjs';

const implementationSlot = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';
const word = z.string().regex(/^0x[0-9a-f]{64}$/i).transform(value => value.toLowerCase());
const address = z.string().regex(/^0x[0-9a-f]{40}$/i).transform(value => value.toLowerCase());
const reference = z.string().min(1).max(256);
const approval = z.strictObject({
  version: z.literal(1),
  chainId: z.literal(8453),
  subject: address,
  runtimeCodeHash: word,
  implementation: address.optional(),
  reviewedSource: z.strictObject({
    revision: z.string().regex(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i),
    artifactSha256: word,
    runtimeCodeHash: word,
    compiler: reference,
    deploymentTransaction: word.optional(),
    auditReference: reference.optional(),
  }).optional(),
});

export function compareReviewedIdentity(root, manifest, input) {
  const approved = approval.safeParse(manifest);
  if (!approved.success) return { status: 'verification-incomplete', reason: 'invalid-approval-manifest' };
  const { subject, runtimeCodeHash, implementation, reviewedSource } = approved.data;
  const base = { subject, expectedRuntimeCodeHash: runtimeCodeHash, scope: 'caller-supplied-state-root-and-approval' };
  if (reviewedSource && reviewedSource.runtimeCodeHash !== runtimeCodeHash) {
    return { status: 'verification-incomplete', reason: 'approval-runtime-hashes-disagree', ...base };
  }
  try {
    const proof = verifyAccountProof(root, subject, implementation ? [implementationSlot] : [], input?.proof ?? input);
    let codeHash = proof.codeHash;
    if (implementation) {
      const raw = BigInt(proof.storage[0].value).toString(16);
      if (raw.length > 40) return { status: 'verification-incomplete', reason: 'implementation-word-is-not-an-address', ...base };
      const observed = '0x' + raw.padStart(40, '0');
      if (observed !== implementation) return { status: 'identity-changed', reason: 'implementation-address', observedImplementation: observed, ...base };
      codeHash = verifyAccountProof(root, implementation, [], input?.implementationProof).codeHash;
    }
    if (codeHash !== runtimeCodeHash) return { status: 'identity-changed', reason: 'deployed-runtime-code-hash', observedRuntimeCodeHash: codeHash, ...base };
    if (!reviewedSource) return { status: 'source-relationship-unavailable', observedRuntimeCodeHash: codeHash, ...base };
    return { status: 'identity-matched', observedRuntimeCodeHash: codeHash, ...base };
  } catch {
    return { status: 'verification-incomplete', reason: 'missing-or-invalid-inclusion-proof', ...base };
  }
}
