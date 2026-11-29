# Verify an approved Base implementation

These public historical observations cover the Base L2 cross-domain messenger at `0x4200000000000000000000000000000000000007`. The baseline at block 40,000,000 records runtime hash `0x1f958654ab06a152993e7a0ae7b6dbb0d4b19265cc9337b8789fe1353bd9dc35`. Both snapshots were acquired on November 28, 2026. The later observation is at block 63,581,949. These two heights bound the comparison. The records do not identify the transaction that changed the implementation. [Reviewed source data](https://github.com/sharb1235-hash/midas-developer-docs/tree/main/research)

From the repository root, reproduce the review and compare these two observations.

```sh
node guard/cli.mjs verify guard/examples/messenger-before.json
node guard/cli.mjs lock capture guard/examples/messenger-before.json --fields runtimeCodeHash,implementationAddress,adminAddress --finality canonical-at-read > candidate.json
node guard/cli.mjs lock approve candidate.json --digest d4447f176b86b8db25259d12dedf925e232210ca4dd88ce79fdf326827281b1c > blockvellum.lock.json
node guard/cli.mjs lock validate blockvellum.lock.json
node guard/cli.mjs lock check blockvellum.lock.json --evidence guard/examples/messenger-before.json --block 40000000 --as-of 2026-11-28T23:17:00Z
node guard/cli.mjs lock check blockvellum.lock.json --evidence guard/examples/messenger-after.json --block 63581949 --as-of 2026-11-28T23:17:00Z
```

The first check returns PASS and exit 0. The second returns DRIFT and exit 1. The implementation changed from `0xc0d3c0d3c0d3c0d3c0d3c0d3c0d3c0d3c0d30007` to `0xfe016829cbd44b469a4bb76ed95343a9458dcba6`. The administrator and the proxy runtime code hash matched at both endpoints. These reports include slot evidence. Start a separate capture with `--fields implementationAddress,implementationCodeHash` to approve the target’s own runtime where both facts are available.

## Use the result in automation

- [Post-deployment verification](post-deployment.yml) accepts a deployment block and checks a separately reviewed manifest. The example uses the interim Railway staging and production-readiness endpoint. Set `BLOCKVELLUM_ORIGIN` to the HTTPS service you have verified or adapt the workflow to read your own authorized provider.
- [Scheduled dependency checks](dependency-checks.yml) reads a fresh finalized head from a developer-supplied RPC. Store the endpoint in an Actions secret. Choose a cadence consistent with your provider use limits.
- [Pre-release verification](pre-release.yml) runs a deterministic historical check on a pull request or manual dispatch. Replace the example with your own reviewed manifest, block, reference time and stored report.
- [Agent verification](agent-check.mjs) prints a structured decision and preserves the exit policy. Run `node guard/examples/agent-check.mjs` from the public checkout to reproduce the recorded baseline. An agent can read `status`, `blocking` and `dependencies[].fields[].evidence` before it proceeds.

Copy a desired YAML example into your own `.github/workflows/`. Keep manifests and reports for private deployments in an access-controlled repository. The copy of these examples under `guard/examples/` does not start a scheduled job.
