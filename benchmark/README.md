# BlockVellum Genome historical benchmark

This small regression set compares retained Base account bytecode hashes and captured ERC-1967 control slots at heights 40,000,000 and 63,581,949. The corpus contains seven curated public contract addresses, their two pinned observations, and the expected comparison labels. The observations are a selected extract from the Base Atlas. They cover the exact block hashes in the corpus. [Base contract directory](https://docs.base.org/specifications/reference/base-contracts) · [ERC-1967](https://eips.ethereum.org/EIPS/eip-1967)

```sh
node verify.mjs
```

The script reads the bundled [`cases.json`](cases.json), checks both block identities, compares the supported fields and exits nonzero on a disagreement. It makes zero RPC calls and requires Node 24 with no dependencies.

| Group | Contracts | Matched known fields | Preserved unknowns |
|---|---:|---:|---:|
| Development historical observations | 2 | 4/4 | 4/4 |
| Held-out historical observations | 5 | 13/13 | 7/7 |

The held-out labels cover different archived addresses. They come from the same Atlas acquisition. Some implementation slots changed while the proxy bytecode remained identical. A `null` slot represents an observed zero. An omitted field represents an observation gap. The primary bytecode and slot source was Base's RPC. Blockscout links provide block-explorer references, and dRPC corroboration covers the listed header fields. The slot values in this benchmark are retained primary RPC observations. [Base node endpoints](https://docs.base.org/get-started/connect-to-base)

The expected labels cover retained bytecode, implementation and administrator slots and unknown ownership. The historical pairs leave intermediate changes, events, reorganizations, alternate proxy patterns, source identity and security conclusions unresolved. Coverage and timing claims apply to this regression dataset. Live detection and competitor performance were outside the run.

The standalone comparator is MIT-licensed. The corpus contains public chain observations and retains their acquisition sources.
