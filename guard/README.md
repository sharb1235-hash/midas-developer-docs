# BlockVellum Guard

Guard checks a reviewed blockchain dependency manifest against specific observations on Base. Developers can use the Node 24 CLI and GitHub Action locally or in CI. A dependency can pin the runtime code, EIP-1967 implementation, implementation code hash, proxy administrator and public `owner()` result.

## Reproduce a result

Clone the public release and run the baseline against an included real Base observation. Node 24 is the only runtime dependency.

```sh
git clone --branch guard-v1.1.1 --depth 1 https://github.com/sharb1235-hash/midas-developer-docs.git
cd midas-developer-docs
node guard/cli.mjs lock validate guard/examples/blockvellum.lock.json
node guard/examples/agent-check.mjs
```

The agent command returns PASS at Base block 40,000,000. The [worked example](examples/README.md) reproduces a later implementation change and shows the separate capture and approval steps. The [Lock v1 specification](LOCK.md) documents supported fields, evidence assurance and exit-policy precedence.

## Observe a contract

```sh
export BLOCKVELLUM_ORIGIN=https://midas-api-staging.up.railway.app
node guard/cli.mjs inspect 0x4200000000000000000000000000000000000006 40000000 > observation.json
node guard/cli.mjs verify observation.json
node guard/cli.mjs assert observation.json --code 0x8a3a1f6a9f9dce633117adee5b458245835a8645a8c8726a26382a4622508b1c
node guard/cli.mjs diff 0x4200000000000000000000000000000000000006 39999999 40000000
node guard/cli.mjs report sample-contract
```

Hosted reads require an explicit `BLOCKVELLUM_ORIGIN`. The Railway URL in this example is the interim service used for staging and production-readiness tests. Select the origin you trust explicitly when using any Guard release. Offline and developer-RPC modes work independently. Archived coverage depends on the address and block. A current check requires a fresh finalized report. If the service cannot establish the requested evidence, Guard returns UNKNOWN. Guard sends no payment. For private dependencies, downloaded reports support offline checks.

To use your own authorized Base RPC provider, place its HTTPS endpoint in `BLOCKVELLUM_RPC_URL` and opt in with `--direct-rpc`. A current check requests `finalized`, reads identified fields at its canonical block hash, and checks the header again. The direct reader has a 45-second total deadline, seven-second RPC timeouts, a 96-call cap per command and a 128 KiB runtime-bytecode limit. Provider usage may incur charges under your agreement. RPC credentials belong in your CI secret store. Ordinary clients can use a local package archive produced by `npm pack ./guard`.

```sh
node guard/cli.mjs lock observe 0x4200000000000000000000000000000000000007 --fields runtimeCodeHash,implementationAddress,implementationCodeHash --direct-rpc > observed.json
node guard/cli.mjs lock capture observed.json --fields runtimeCodeHash,implementationAddress,implementationCodeHash > candidate.json
node guard/cli.mjs lock check blockvellum.lock.json --direct-rpc
```

Review the candidate, then pass its reviewed digest to `lock approve` to generate `blockvellum.lock.json`. Read a report from stdin using `-`. Digest-only verification checks integrity. A source must be trusted to describe the correct chain state.

## GitHub Action

```yaml
permissions:
  contents: read
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
        with:
          persist-credentials: false
      - uses: sharb1235-hash/midas-developer-docs/guard@guard-v1.1.1
        with:
          lockfile: guard/examples/blockvellum.lock.json
          evidence: guard/examples/messenger-before.json
          block: '40000000'
          as_of: '2026-11-28T23:17:00Z'
```

Lock mode produces `digest`, `status` and `blocking` outputs. A supplied evidence path reads only a file inside the checked-out workspace. Existing pinned `address`, `block`, `code` and `implementation` Action inputs remain available. The [workflow examples](examples/README.md) cover scheduled, post-deployment, pre-release and agent use. Projects with protected release workflows can pin the Action to a reviewed commit SHA. The [MIT license](LICENSE) covers the Guard source, schema and documentation. Observed public chain values retain their cited provenance.
