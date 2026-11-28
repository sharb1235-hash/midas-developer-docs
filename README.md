# MIDAS developer quickstart

Explore five Base evidence services, inspect their input and output schemas, and retrieve historical examples. Discovery is public and requires no wallet or API key. The live staging preview is scheduled to close on **December 12, 2026 at 23:59 UTC**. The GitHub Pages site hosts the static documentation and playground. [Browse the developer site](https://sharb1235-hash.github.io/midas-developer-docs/)

## Live staging endpoints

| Endpoint | What you can do |
| --- | --- |
| [Documentation](https://midas-api-staging.up.railway.app/docs) | Browse the quickstart and request examples. |
| [Catalog](https://midas-api-staging.up.railway.app/v1/catalog) | Look up service IDs, paths, schemas, network, prices and availability. |
| [Status](https://midas-api-staging.up.railway.app/v1/status) | Check the current mode, chain ID, payment and billing switches. |
| [Historical examples](https://midas-api-staging.up.railway.app/v1/examples) | Inspect recorded requests, results and provenance. |
| [OpenAPI](https://midas-api-staging.up.railway.app/openapi.json) | Read the machine-readable REST specification. |
| [Streamable HTTP MCP](https://midas-api-staging.up.railway.app/mcp) | Send MCP protocol requests over HTTP POST. |

The catalog covers contract snapshots, contract comparisons, transaction receipts, onchain claim checks and batch snapshots. `priceAtomic` is expressed in millionths of one USDC. For example, `150000` represents 0.15 USDC. **Both testnet and live payments are disabled in this preview.** A service with `availability: "preview"` supports discovery and archived examples. Historical examples carry their original block references.

## Discover with Python

Clone this repository, then run any of these commands from its root with Python 3. The example uses the standard library.

```sh
python examples/discover.py catalog
python examples/discover.py examples
python examples/discover.py openapi
```

The first command prints each service's ID, REST path, HTTP method, network, atomic price and availability. In the examples response, match a service ID to its recorded request, response and provenance. [Python source](examples/discover.py)

## Discover with TypeScript

Use Node.js 24.15 or later in the 24.x series. Install the pinned dependencies and run the read-only catalog command.

```sh
npm ci --ignore-scripts
npm run discover
```

The command prints one JSON object per service. The client also contains a Base Sepolia x402 buyer and a recovery journal for an enabled test environment. In this staging preview, use the `discover` command. It reads the catalog without loading a wallet, signing a payment or writing an order. [CLI example](examples/buyer.ts) · [TypeScript client](examples/midas-client.ts)

## Connect an MCP client

In a client that supports Streamable HTTP, add a server named `midas` with URL `https://midas-api-staging.up.railway.app/mcp` and HTTP transport. Clients that accept an `mcpServers` configuration can use the supplied JSON. [MCP client configuration](examples/mcp.json)

1. Connect and list tools.
2. Call `get_catalog` with `{}` to discover services and their availability.
3. Call `get_example` with `{"serviceId":"contract"}` to retrieve a historical contract snapshot.

The five `prepare_*` tools construct corresponding REST request descriptions for inspection. Calling a preparation tool does not submit the request or authorize a payment.
