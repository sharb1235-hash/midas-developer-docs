# BlockVellum Guard

Guard checks the integrity of evidence JSON and compares the observed runtime code or EIP-1967 implementation at a specified Base block against your expectation. It requires Node.js 24 and uses the standard library.

## CLI

From the repository root, select staging during rollout. The built-in production origin is `https://api.midasproof.com`.

```sh
export BLOCKVELLUM_ORIGIN=https://midas-api-staging.up.railway.app
node guard/cli.mjs inspect 0x4200000000000000000000000000000000000006 40000000 > observation.json
node guard/cli.mjs verify observation.json
node guard/cli.mjs assert observation.json --address 0x4200000000000000000000000000000000000006 --block 40000000 --code 0x8a3a1f6a9f9dce633117adee5b458245835a8645a8c8726a26382a4622508b1c
node guard/cli.mjs diff 0x4200000000000000000000000000000000000006 39999999 40000000
node guard/cli.mjs report sample-contract
```

In PowerShell use `$env:BLOCKVELLUM_ORIGIN = 'https://midas-api-staging.up.railway.app'`. A failed expectation exits with status 1. Use `-` for evidence on standard input. Private evidence can be checked offline after download by an authorized customer.

## GitHub Action

Save this workflow in `.github/workflows/deployment-evidence.yml`. Run it manually from the Actions tab. Replace the address, block and expected code or implementation with expectations your own deployment process established.

```yaml
name: Verify pinned deployment evidence
on: workflow_dispatch
permissions: {}
jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 3
    steps:
      - id: guard
        uses: sharb1235-hash/midas-developer-docs/guard@guard-v1.0.0
        env:
          BLOCKVELLUM_ORIGIN: https://midas-api-staging.up.railway.app
        with:
          address: '0x4200000000000000000000000000000000000006'
          block: '40000000'
          code: '0x8a3a1f6a9f9dce633117adee5b458245835a8645a8c8726a26382a4622508b1c'
```

The `digest` output is the verified envelope's SHA-256 digest. The underlying chain claim depends on the network, block and provider identified in the report. Two observations can miss intermediate changes. The MIT license covers Guard in this directory. [License](LICENSE)
