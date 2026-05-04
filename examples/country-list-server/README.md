# Country List API — Remote Proxy Example

This example deploys [country-list-js](https://github.com/i-rocky/country-list-js) as a remote API on Vercel.

## What it does

Exposes all `country-list-js` methods as HTTP endpoints:

```
GET  /health      → { status: 'ok' }
GET  /metadata    → { library, version, methods, ... }
POST /invoke      → { method: 'findByIso2', args: ['US'] }
```

## Deploy

```bash
cd examples/country-list-server
npm install  # installs remote-lib-proxy + country-list-js as dev deps
vercel --prod
```

**Or one-liner:**
```bash
npx vercel --prod -e NODE_ENV=production
```

## Use client

```js
import { createRemoteLibProxy } from 'remote-lib-proxy';

const countries = createRemoteLibProxy('https://your-app.vercel.app');

const japan = await countries.findByName('Japan');
console.log(japan); // { name: 'Japan', capital: 'Tokyo', ... }

const byPhone = await countries.findByPhoneNbr('+81');
// returns array of countries with +81 prefix
```

## Environment

No env vars required. The library is installed via Vercel's npm install.

---

This is a minimal example. The full `remote-lib-proxy` package supports:
- Custom middleware, logging, rate limiting
- Express/Fastify integration
- Instrumentation & metrics
- TypeScript generation from metadata
