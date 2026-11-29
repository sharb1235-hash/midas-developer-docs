# BlockVellum Proof

Experimental, MIT-licensed offline verification of supported EVM account and nonzero storage inclusion proofs under a caller-supplied state root. Use Node 24. The verifier reads a local proof and validates the account's nonce, balance, code hash and storage root, then the exact requested storage words. It makes no RPC requests. [EIP-1186](https://eips.ethereum.org/EIPS/eip-1186) · [Ethereum Merkle Patricia Trie](https://ethereum.org/developers/docs/data-structures-and-encoding/patricia-merkle-trie/) · [RLP](https://ethereum.org/developers/docs/data-structures-and-encoding/rlp/)

## Verify the public Base vector

From this directory, install the locked dependencies and run the CLI against the retained Base L2 Standard Bridge account and implementation slot at block 63,581,949. The supplied root and address are independent command arguments. [Base contract directory](https://docs.base.org/specifications/reference/base-contracts) · [ERC-1967](https://eips.ethereum.org/EIPS/eip-1967)

```sh
npm ci --ignore-scripts
node cli.mjs fixtures/base-bridge-proof.json \
  --root 0x51d0ec80ff70fc05b81e6c98563139633ec262055d3f99a59cef97028ce5a242 \
  --address 0x4200000000000000000000000000000000000010 \
  --slot 0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc
```

The result `verified-under-supplied-root` identifies the cryptographic assertion actually checked. Establish root provenance, chain identity, canonicality and finality separately. The vector's block metadata is supplied context. For a downloaded proof, obtain the expected root separately from the proof source before relying on the result. A report digest establishes report integrity. This tool checks state inclusion under the expected root.

The CLI accepts an `eth_getProof` payload directly or inside a `proof` field, with a file path or `-` for standard input. Specify each expected nonzero storage word with a separate `--slot`. Omit slots for an account-only package whose storage proof list is empty. The verifier supports inclusion. Account absence, zero values, non-inclusion, beacon traversal and canonical-root establishment are outside the supported format. Exit status 1 means the proof failed or the format was unsupported. Exit status 2 means the required arguments were missing or invalid.

`verify.mjs` exports `verifyAccountProof(root, address, slots, proof)` for local programs. The JavaScript is generated from the same original verifier exercised by the private project's conformance tests. The MIT license covers this standalone verifier and its CLI.

## Compare against an approved reviewed identity

Run `node cli.mjs observation.json --root STATE_ROOT --review approved.json`. Keep `approved.json` separate from the downloaded observation and retain its review provenance in your own records. The approval has `version: 1`, `chainId: 8453`, `subject` and `runtimeCodeHash`. For an ERC-1967 proxy include the approved `implementation` address. A reviewed source link supplies `reviewedSource.revision`, `artifactSha256`, `runtimeCodeHash` and `compiler`. `deploymentTransaction` and `auditReference` are optional. The caller approves the source-to-runtime relationship and independently establishes the root. [Sourcify exact versus metadata matches](https://docs.sourcify.dev/docs/exact-match-vs-match/) · [Solidity metadata](https://docs.sourcify.dev/docs/metadata/)

For a direct subject, provide the account inclusion proof with an empty storage proof list. For a proxy, put the subject proof with the ERC-1967 implementation slot under `proof` and the expected implementation's account-only inclusion proof under `implementationProof`. Both proofs must verify under the same supplied root. A proved different implementation address determines `identity-changed` even if a proof of that other implementation is unavailable.

`identity-matched` exits 0 when the proved runtime identity matches the caller-approved source linkage. `identity-changed` exits 1 when a proved address or runtime code hash differs. `source-relationship-unavailable` and `verification-incomplete` exit 3. These comparisons establish identity under the supplied evidence. Review scope, security and audit validity require separate assessment. The local program API is `compareReviewedIdentity(root, approval, observation)` from `continuity.mjs`.
