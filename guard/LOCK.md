# BlockVellum Lock v1

A `blockvellum.lock.json` records the contract identities a maintainer has approved and the evidence needed to use them. The verifier accepts a manifest, contract snapshots, an evaluation mode and a reference time. Its JSON output identifies the field, expected value, observed value, source method and evidence IDs for each decision. Two people using identical inputs and reference time get identical results.

The portable specification consists of this document and the [strict JSON Schema](lock.schema.json). The reference evaluator runs on Node 24 without external packages. Wallets, subscription credentials and private RPC URLs do not enter a manifest.

## Review a baseline

1. Run `lock observe ADDRESS` to save a contract report, or obtain a trusted report from an authorized source.
2. Run `lock capture REPORT`. The output has `state: "captured"`, source block hashes and report digests. With `--fields`, missing requested fields stop capture. Without this option, the candidate lists only supported fields established by that report. Review the included fields and the omissions.
3. Check the source, block, code, implementation and policy against your deployment records. Compare new captures with your currently approved version. Supply the reviewed SHA-256 to `lock approve CAPTURE --digest SHA256`. Changing any candidate value invalidates that digest. The command writes to stdout. Select the output path explicitly.
4. Commit the approved manifest through your normal code review. Re-running capture or verification never replaces it. The capture digest identifies the original candidate. Git history records subsequent reviewed manual edits to expectations or policy. The evaluation also prints a digest of the complete current manifest.

## File format

The fixed fields are `version: 1`, `state: "approved"` and `methodology: "blockvellum-lock/1.0.0"`. A file has one shared policy and one to twelve dependencies. A dependency contains a positive integer `chainId`, a 20-byte hexadecimal `address`, an optional human-readable `name`, a recorded `baseline` and at least one `expect` value. Unknown keys fail validation. A chain/address pair can occur only once, case-insensitively. Hex addresses and runtime hashes compare case-insensitively.

A baseline records `blockNumber`, `blockHash`, UTC `observedAt` and SHA-256 `reportDigest`. The recorded block hash must match an evaluation at that same height. A disagreement produces UNKNOWN. The reference implementation uses safe integers for heights and UTC RFC 3339 times with up to three fractional digits.

| Expected field | Evidence used on Base |
| --- | --- |
| `runtimeCodeHash` | Keccak-256 of deployed runtime bytes. A documented empty code result contradicts an expected deployed hash. |
| `implementationAddress` | Address read from the EIP-1967 implementation slot. Explicit `null` represents a sampled zero slot. |
| `implementationCodeHash` | Runtime code at the nonzero address from that slot. Both facts must refer to the same block. An unavailable or absent target hash gives UNKNOWN. |
| `adminAddress` | Address read from the EIP-1967 administrator slot. An explicit sampled zero slot can be approved as `null`. |
| `ownerAddress` | Address returned by the `owner()` selector. The return value describes the public interface at this block. |
| `multisigOwners`, `multisigThreshold`, `timelockMinDelaySeconds` | Portable declarations reserved for verifier implementations that establish these assertions. Guard 1.1 returns UNSUPPORTED. |

The administrator slot does not enumerate arbitrary access-control roles. A zero slot establishes only its sampled contents. Owner discovery cannot prove all parties capable of changing a contract. Version 1.1 implements Base mainnet, chain ID 8453. A structurally valid declaration on another chain returns UNSUPPORTED.

## Policy, evidence and clock

`maxAgeSeconds` ranges from 1 to 2,592,000. The default is 86,400 seconds. `requiredFinality` accepts `canonical-at-read`, `safe` or `finalized`, in increasing order. The default is `finalized`. `minimumVerificationLevel` ranges from 1 to 3 and defaults to 1. `onUnknown` and `onUnsupported` each accept `fail` or `warn` and default to `fail`.

A current check requires a recent finalized-head observation. Both the block’s onchain timestamp and the acquisition timestamps must satisfy the age policy. An explicit historical block requires an exact height and a recent acquisition relative to the reference time. Historic block timestamps can be older. The CLI accepts `--as-of` only alongside `--block`. Replaying a historical result with an archived clock reproduces the decision as of that clock. An observation from after the specified time gives UNKNOWN.

The evaluator validates each envelope digest, every fact digest, chain, address, acquisition time and block anchor. It requires an unambiguous observation per dependency. Two different reports for the same contract are ambiguous in this verifier. Two inputs alone do not establish independent acquisition. A malformed unidentifiable input prevents a positive decision. Each positive field reference includes its source ID, method, address, retrieval time and digest. Archived reports may omit later assertion types. The client retains that uncertainty.

A level 1 field is an observed RPC value. Level 2 requires independently corroborating that same field at the same block. Level 3 requires a verified state assertion and an explicitly trusted root. Guard 1.1 establishes level 1. A policy requiring a higher level receives UNKNOWN from this verifier. An offline report’s digest checks content integrity. Source authenticity depends on trusted acquisition or authenticated artifact transfer. Anyone able to replace an offline report and recalculate its digest can also replace its claims.

The payload digest uses lowercase hexadecimal SHA-256 of a UTF-8 JSON serialization with object keys ordered by JavaScript UTF-16 string order, arrays in source order, JSON.stringify number/string encoding, and no whitespace. For an envelope remove `resultDigest`. For a field fact remove `id` and `retrievedAt`. For a capture remove `captureDigest` and retain `state: "captured"`. Inputs use finite JSON numbers and the schema’s integer bounds.

## Decisions

| Status | Meaning | Default CI exit |
| --- | --- | --- |
| `PASS` | Every required field matched the approved value. | 0 |
| `DRIFT` | At least one supported field had qualifying contradictory evidence. | 1 |
| `UNKNOWN` | A supported field lacked adequate, timely, consistent evidence. | 2 |
| `UNSUPPORTED` | An assertion or chain falls outside this verifier’s scope. | 3 |

Aggregate precedence is DRIFT, UNKNOWN, UNSUPPORTED, PASS. Policy determines blocking separately across every field. DRIFT always blocks. With `warn` a result can retain its uncertainty status while exiting zero. If an UNKNOWN is configured as a warning and an UNSUPPORTED field blocks, the aggregate remains UNKNOWN and the exit is 3. Exact `PASS` is available for callers that require every assertion to succeed. A malformed CLI request or manifest exits 64.

See the [worked Base Messenger example](examples/README.md), [EIP-1967 slot definition](https://eips.ethereum.org/EIPS/eip-1967) and [EIP-1898 canonical block hash reads](https://eips.ethereum.org/EIPS/eip-1898).
