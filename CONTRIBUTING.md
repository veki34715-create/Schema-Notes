# Contributing

Use Node.js 22 or later and npm. Fork the repository, clone your fork and create a topic branch off main. Run these checks from the repository root.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run smoke
```

Biome checks formatting and lint rules. Run `npm exec -- biome check --write src test` to apply fixes. Tests compile TypeScript before using Node's test runner. The smoke test needs npm registry access for runtime dependencies. It packs the built CLI and installs it into a disposable consumer outside the checkout.

Use invented identifiers, dummy URLs and recognizable fake secrets only. Include a regression test for new behavior and check stdout and stderr. If the demo changes, regenerate both sample reports using the README commands and review the diff. Keep JSON ordering stable and discuss changes to the report contract.

Open a pull request against main with rationale, test results and any compatibility impact. Follow [SECURITY.md](SECURITY.md) for private reports.
