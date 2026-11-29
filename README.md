# BlockVellum

BlockVellum helps developers and agents inspect Base contracts, compare pinned observations and track supported changes. This repository contains public developer clients, historical documentation, original research and BlockVellum Guard. [Hosted product](https://midas-api-production-ceb02428.up.railway.app/) · [Developer documentation](https://sharb1235-hash.github.io/midas-developer-docs/docs/) · [Current status](https://midas-api-production-ceb02428.up.railway.app/v1/status)

## Start with a recorded observation

The Pages playground provides five recorded Base Mainnet examples with requests, limits, provenance and downloadable schemas. The production service on Railway provides interactive evidence, REST and MCP. Checkout and paid API requests are disabled at release. Check the live status and catalog before integrating. [Historical playground](https://sharb1235-hash.github.io/midas-developer-docs/playground/) · [Production catalog](https://midas-api-production-ceb02428.up.railway.app/v1/catalog) · [OpenAPI](https://midas-api-production-ceb02428.up.railway.app/openapi.json)

| Tool | Workflow |
| --- | --- |
| [Explorer](https://midas-api-production-ceb02428.up.railway.app/explorer) | Inspect a Base address at a supported block and read the evidence for each recorded field. |
| [Diff](https://midas-api-production-ceb02428.up.railway.app/diff) | Compare two observations, including known changes and fields outside the acquisition scope. |
| [Evidence reports](https://midas-api-production-ceb02428.up.railway.app/reports) | Read archived reports, download JSON and verify a report's digest. |
| [Contract Atlas](https://midas-api-production-ceb02428.up.railway.app/atlas) | Review documented Base addresses, issuer references and pinned observations. |
| [Watch](https://midas-api-production-ceb02428.up.railway.app/watch) | Register a free private account and open the watchlist. Adding monitors requires an active subscription. |

## Verify a blockchain dependency lock

Guard 1.1 checks an explicitly reviewed manifest against block-specific observations. The included Messenger example reproduces matching runtime and administrator fields alongside an actual implementation change. The client supports independent historical replay, current finalized-head checks, direct authorized Base RPC and private offline evidence. [Guard CLI and GitHub Action](guard/) · [Lock v1 specification](guard/LOCK.md) · [Machine-readable schema](guard/lock.schema.json)

```sh
node guard/cli.mjs lock validate guard/examples/blockvellum.lock.json
node guard/examples/agent-check.mjs
```

The complete example shows the two historical checks, separate capture and approval, deterministic CI exits, and the evidence behind each field. Guard 1.1.1 requires an explicitly selected HTTPS origin for hosted reads. For production Base Mainnet evidence, set `BLOCKVELLUM_ORIGIN=https://midas-api-production-ceb02428.up.railway.app`. [Historical implementation example and CI workflows](guard/examples/) · [MIT license](guard/LICENSE)

## Use the developer clients

The standard-library Python client reads discovery information. The Node.js client uses the checked-in dependency lock. Both `discover` commands are read-only and require no credential.

```sh
export BLOCKVELLUM_ORIGIN=https://midas-api-production-ceb02428.up.railway.app
python examples/discover.py catalog
npm ci --ignore-scripts
npm run discover
```

The TypeScript buyer implements quotes and recovery only for an authorized Base Sepolia rehearsal on staging. Follow the separate staging-origin and test-wallet instructions. Store account credentials and recovery material privately. [Python](examples/discover.py) · [TypeScript](examples/midas-client.ts) · [Base Sepolia buyer setup](examples/#buy-one-base-sepolia-test-snapshot)

The MIT license covers the code in `examples/` and BlockVellum's original `inputSchema` and `outputSchema` definitions in `catalog.json`. Evidence records identify their public sources. [Client and schema license](examples/LICENSE)

## Connect over MCP

Configure Streamable HTTP on the production MCP endpoint. Call `get_catalog` to list the five services and `get_example` with `{"serviceId":"contract"}` to read a historical observation. The five `prepare_*` tools return request descriptions and current availability for separate REST calls. [Client configuration](examples/mcp.json) · [Production MCP](https://midas-api-production-ceb02428.up.railway.app/mcp)

## Reproduce the research

Our initial comparison spans two pinned Base blocks and 25 documented contracts. It includes field-specific provenance and addresses for independent inspection. [Two-block transparency report](research/two-block-review.md) · [Selected observations](research/base-observations.json)
