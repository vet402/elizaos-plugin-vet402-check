# Contributing

This repository is a **standalone** elizaOS plugin. It is intentionally **outside** `elizaOS/eliza` (the community plugin registry is retired).

## Development

- Node.js >= 20
- `npm install`
- `npm run build` — compile TypeScript to `dist/`
- `npm test` — build + `node --test tests/*.test.js`
- `npm run lint` — typecheck without emit

## Pull requests

1. Describe behavior changes and how fail-open / BLOCK semantics are affected.
2. Include test updates for `src/vet402-check.ts` logic.
3. Do not add signing, key storage, or automatic payment.

## Publishing

Publish under your own npm scope or as `elizaos-plugin-*` per historical elizaOS third-party guidance. Do not use `@elizaos/*`.