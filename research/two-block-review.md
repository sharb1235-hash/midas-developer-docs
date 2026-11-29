# Five implementation changes behind stable runtime code

BlockVellum compared 25 documented Base Mainnet deployments between blocks **40,000,000** and **63,581,949**. All 25 returned the same runtime code hash at the two endpoints. Nine were additionally sampled for EIP-1967 storage. Five of those nine returned a different implementation address. The chosen administrator slot agreed across both reads for all nine. [Earlier block](https://base.blockscout.com/block/40000000) · [Later block](https://base.blockscout.com/block/63581949) · [Public observations and issuer sources](base-observations.json)

| Atlas entry | Observation |
| --- | --- |
| [L2 CrossDomainMessenger](https://midas-api-production-ceb02428.up.railway.app/atlas/l2-messenger) | Different implementation address. |
| [L2 Standard Bridge](https://midas-api-production-ceb02428.up.railway.app/atlas/l2-standard-bridge) | Different implementation address. |
| [L1 Block Attributes](https://midas-api-production-ceb02428.up.railway.app/atlas/l1-block) | Different implementation address. |
| [L2 To L1 Message Passer](https://midas-api-production-ceb02428.up.railway.app/atlas/l2-message-passer) | Different implementation address. |
| [Aave V3 Pool](https://midas-api-production-ceb02428.up.railway.app/atlas/aave-v3-pool) | Different implementation address. |

## Reproduce the comparison

The evidence was acquired November 28, 2026. The public JSON includes each contract's documented source, both block hashes, runtime code hashes and the selected EIP-1967 words. To reproduce the source reads, obtain the cited block, call `eth_getCode` on the named address at that block hash, and compute Keccak-256 over the runtime bytes. For entries with `eip1967`, repeat `eth_getStorageAt` with the implementation and administrator slots from the standard. [Base network documentation](https://docs.base.org/get-started/connect-to-base) · [EIP-1967](https://eips.ethereum.org/EIPS/eip-1967)

The following command reads only the downloaded JSON and prints the counts. Run it from the repository root with Node.js 24.

```sh
node --input-type=module -e '
  import { readFileSync } from "node:fs";
  const { observations } = JSON.parse(readFileSync("research/base-observations.json"));
  const slots = observations.filter(row => row.records.every(record => record.eip1967));
  const changes = (rows, field) => rows.filter(({ records: [a,b] }) => field(a) !== field(b)).length;
  console.log({
    contracts: observations.length,
    bytecodeChanges: changes(observations, row => row.codeHash),
    sampledForEip1967: slots.length,
    implementationChanges: changes(slots, row => row.eip1967.implementation?.toLowerCase()),
    adminChanges: changes(slots, row => row.eip1967.admin?.toLowerCase()),
  });
'
```

## Scope

Base and dRPC agreed on the selected block headers, including the state roots. Blockscout separately reported matching hash, height and timestamp. Runtime bytecode and storage observations came from the Base RPC. The two Safe deployments also matched their issuer-published runtime hashes. Independent header agreement alone does not establish a cryptographic proof of the sampled storage.

These selected contracts describe a limited sample. Changes that occurred and reverted between the two blocks are invisible to this comparison. A zero EIP-1967 word leaves other proxy designs and control paths unresolved. The report does not establish the time or cause of a change. [Safe deployment artifacts](https://github.com/safe-global/safe-deployments) · [OP Stack predeploys](https://specs.optimism.io/protocol/predeploys.html) · [Base Atlas](https://midas-api-production-ceb02428.up.railway.app/atlas)
