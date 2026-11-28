# BlockVellum

**Every claim. Backed by evidence.** BlockVellum helps developers and agents inspect Base contracts, compare pinned observations and track supported changes. This repository contains public developer clients, historical documentation, original research and BlockVellum Guard. [Hosted product](https://midas-api-staging.up.railway.app/) · [Developer documentation](https://sharb1235-hash.github.io/midas-developer-docs/docs/) · [Current status](https://midas-api-staging.up.railway.app/v1/status)

## Start with a recorded observation

The Pages playground provides five genuine Base Mainnet examples with requests, limits, provenance and downloadable schemas. The hosted service provides interactive evidence, REST and MCP. The working preview uses Railway and is scheduled through December 12, 2026 at 23:59 UTC. Check the live status and catalog for the release and current commercial availability. [Historical playground](https://sharb1235-hash.github.io/midas-developer-docs/playground/) · [Service catalog](https://midas-api-staging.up.railway.app/v1/catalog) · [OpenAPI](https://midas-api-staging.up.railway.app/openapi.json)

The Campaign II tools share the following public entry points.

| Tool | Workflow |
| --- | --- |
| [Explorer](https://midas-api-staging.up.railway.app/explorer) | Inspect a Base address at a supported block and read the evidence for each recorded field. |
| [Diff](https://midas-api-staging.up.railway.app/diff) | Compare two observations, including known changes and fields outside the acquisition scope. |
| [Evidence reports](https://midas-api-staging.up.railway.app/reports) | Read archived reports, download JSON and verify a report's digest. |
| [Contract Atlas](https://midas-api-staging.up.railway.app/atlas) | Review documented Base addresses, issuer references and pinned observations. |
| [Watch](https://midas-api-staging.up.railway.app/watch) | Open a private account, inspect your watchlist and read the change inbox. Eligibility and checkout depend on the current environment. |

## Run Guard

Use Node.js 24. Guard reads evidence and verifies expectations without a wallet. Set the origin explicitly when using staging.

```sh
export BLOCKVELLUM_ORIGIN=https://midas-api-staging.up.railway.app
node guard/cli.mjs inspect 0x4200000000000000000000000000000000000006 40000000 > observation.json
node guard/cli.mjs verify observation.json
node guard/cli.mjs assert observation.json --code 0x8a3a1f6a9f9dce633117adee5b458245835a8645a8c8726a26382a4622508b1c
```

In PowerShell, set `$env:BLOCKVELLUM_ORIGIN = 'https://midas-api-staging.up.railway.app'`. Guard includes a GitHub Action for checking a deployment against an explicit expected code hash or implementation. [Guard commands and workflow](guard/) · [MIT license for Guard](guard/LICENSE)

## Use the developer clients

The standard-library Python client reads discovery information. The Node.js client uses the checked-in dependency lock. Both `discover` commands are read-only and require no credential.

```sh
python examples/discover.py catalog
npm ci --ignore-scripts
npm run discover
```

The TypeScript buyer also implements quotes and recovery for a configured Base Sepolia test environment. Store account credentials and recovery material privately. [Python](examples/discover.py) · [TypeScript](examples/midas-client.ts) · [Buyer example](examples/buyer.ts)

The MIT license covers the code in `examples/` and BlockVellum's original `inputSchema` and `outputSchema` definitions in `catalog.json`. Evidence records identify their public sources. [Client and schema license](examples/LICENSE)

## Connect over MCP

Configure Streamable HTTP on the staging MCP endpoint. Call `get_catalog` to list the five services and `get_example` with `{"serviceId":"contract"}` to read a historical observation. The five `prepare_*` tools return request descriptions that a caller can inspect before deciding whether to submit a separate REST request. [Client configuration](examples/mcp.json) · [Staging MCP](https://midas-api-staging.up.railway.app/mcp)

## Reproduce the research

Our initial comparison spans two pinned Base blocks and 25 documented contracts. It includes field-specific provenance and addresses for independent inspection. [Two-block transparency report](research/two-block-review.md) · [Selected observations](research/base-observations.json)
