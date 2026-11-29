# BlockVellum developer examples

Set `BLOCKVELLUM_ORIGIN` to the verified HTTPS origin you intend to use. Supply the origin without a path, port, credentials or trailing slash so the same value works with shell commands and the MCP template. Use the interim Railway production origin below for read-only Base Mainnet discovery. The service status and catalog show current availability. [Developer guide](https://sharb1235-hash.github.io/midas-developer-docs/docs/)

```sh
export BLOCKVELLUM_ORIGIN=https://midas-api-production-ceb02428.up.railway.app
```

In PowerShell, use `$env:BLOCKVELLUM_ORIGIN = 'https://midas-api-production-ceb02428.up.railway.app'`.

## Discover and inspect

From this directory, use Node 24 and its locked dependencies. Python discovery uses the standard library.

```sh
npm ci --ignore-scripts
node --import tsx buyer.ts discover
python discover.py catalog
python discover.py examples
python discover.py openapi
```

The Node and Python clients also accept `MIDAS_ORIGIN` for compatibility. If you supply both names, give them the same value. The examples use an explicit HTTPS origin and reject redirects.

```sh
curl --disable --proto '=https' --max-time 15 --fail-with-body "$BLOCKVELLUM_ORIGIN/v1/status"
curl --disable --proto '=https' --max-time 15 --fail-with-body "$BLOCKVELLUM_ORIGIN/v1/catalog"
curl --disable --proto '=https' --max-time 15 --fail-with-body "$BLOCKVELLUM_ORIGIN/openapi.json"
curl --disable --proto '=https' --max-time 15 --fail-with-body "$BLOCKVELLUM_ORIGIN/v1/examples"
```

In PowerShell, use `curl.exe` and `$env:BLOCKVELLUM_ORIGIN`.

## Connect over MCP

Merge the entry in [`mcp.json`](mcp.json) into Claude Code's project MCP configuration. The template expands `BLOCKVELLUM_ORIGIN` and appends `/mcp`. Set the same remote URL in other clients using Streamable HTTP. Call `get_catalog` or `get_example` for read-only discovery. A tool such as `prepare_contract` returns a protected REST request and its advertised price. [Claude Code MCP configuration](https://code.claude.com/docs/en/mcp#environment-variable-expansion-in-mcpjson)

## Buy one Base Sepolia test snapshot

`buy` requires a staging service that reports enabled Base Sepolia test payments. Use a dedicated, funded Base Sepolia test wallet and obtain permission for the specific test. The buyer checks the catalog, the exact resource URL, the x402 v2 exact scheme, Circle's canonical test USDC, the approved recipient, the atomic quote and the receipt. It can authorize one request per private state directory. [Coinbase x402 buyer guide](https://docs.cdp.coinbase.com/x402/buyer/quickstart) · [Circle contract addresses](https://developers.circle.com/stablecoins/usdc-contract-addresses)

Use the staging HTTPS origin for this rehearsal. Set `BLOCKVELLUM_ORIGIN` again before running any commands in this section, and verify that `/v1/status` reports chain ID `84532` and payments enabled before quoting. The staging deployment currently reports `mode: preview` and payments disabled. Its authorized window runs through December 12, 2026 at 23:59 UTC.

```sh
export BLOCKVELLUM_ORIGIN=https://midas-api-staging.up.railway.app
```

In PowerShell, use `$env:BLOCKVELLUM_ORIGIN = 'https://midas-api-staging.up.railway.app'`.

On an authorized test deployment, you can check for a 402 quote without signing or printing the private recovery credential.

```sh
curl --disable --proto '=https' --max-time 15 --silent --show-error \
  --output /dev/null --write-out '%{http_code}\n' \
  --json '{"chainId":84532,"address":"0x036CbD53842c5426634e7929541eC2318f3dCF7e","depth":"basic"}' \
  "$BLOCKVELLUM_ORIGIN/v1/intelligence/contract"
```

Use `NUL` in place of `/dev/null` on Windows.

| Variable | Value |
|---|---|
| `BLOCKVELLUM_TEST_BUYER_KEY` | Private key for a dedicated Base Sepolia test buyer |
| `BLOCKVELLUM_TEST_APPROVED_PAY_TO` | Base Sepolia recipient independently confirmed with the BlockVellum operator |
| `BLOCKVELLUM_TEST_MAX_ATOMIC` | Explicit integer test budget. `150000` is 0.15 test USDC. The example caps a purchase at 1 test USDC. |

The corresponding `MIDAS_TEST_BUYER_KEY`, `MIDAS_TEST_APPROVED_PAY_TO` and `MIDAS_TEST_MAX_ATOMIC` aliases still work. Store signing credentials in your private environment and keep them out of source control and logs.

Use an existing private state directory outside the repository and sync folders, with Unix mode `0700` or a Windows ACL restricted to your account and administrators. Use the same state directory and origin throughout the authorized test.

```sh
node --import tsx buyer.ts buy "$PRIVATE_DIRECTORY"
node --import tsx buyer.ts recover "$PRIVATE_DIRECTORY"
```

The buyer saves the original order and its origin in private `order.json` before signing. This journal prevents repeated payment attempts, including concurrent processes. After an interruption or pending response, `recover` sends the bearer credential only to the original origin. It saves the validated receipt and evidence in private `delivery.json`. HTTP 202 means the order awaits reconciliation, 409 means it failed, and 404 means the order or credential is unavailable. Keep the journal until the operator reconciles the order. Use a new directory only for a separately authorized test.

The [MIT license](LICENSE) covers this standalone client directory.
