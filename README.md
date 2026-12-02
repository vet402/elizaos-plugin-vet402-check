# elizaos-plugin-vet402-check

Third-party elizaOS plugin (not submitted to the retired community registry at `plugins.eliza.app`).

Before an agent pays an **x402** HTTP endpoint, action **`VET402_CHECK_X402_URL`** calls vet402's free check API:

`GET https://vet402.com/api/v1/check?url=<encoded x402 URL>`

| Verdict | Behavior |
|---------|----------|
| **ALLOW** | Report success; payment decisions stay with the wallet / caller. |
| **WARN** | Report evidence; suggest showing the user before payment. |
| **BLOCK** | Action fails; do not pay this URL. |
| API down / timeout / missing recommendation | **Fail-open** — report and allow the caller to proceed. A URL with no record is reported as "no record". |

No private keys, no signing, no automatic spend. This does not imply elizaOS core approval of spending (see maintainer note on registry validation vs transaction safety).

## Install (after publish to your npm scope)

```bash
npm install elizaos-plugin-vet402-check
```

Compatibility: `@elizaos/core >= 1.0.0` (tested against 2.x in dev).

## Wire into a character

```ts
import vet402CheckPlugin from "elizaos-plugin-vet402-check";

export const character = {
  // ...
  plugins: [vet402CheckPlugin /*, ...*/],
};
```

Optional setting: `VET402_CHECK_BASE` to override the check API URL (default `https://vet402.com/api/v1/check`).

Requests to the check API send the User-Agent `elizaos-plugin-vet402-check/<version>`.

## CLI-style check (no agent)

After `npm run build`:

```bash
node --input-type=module -e "
import { fetchVet402Check, formatCheckSummary } from './dist/vet402-check.js';
const r = await fetchVet402Check('https://example.com/paid');
console.log(r.body ? formatCheckSummary(r.body) : r);
"
```

## License

MIT