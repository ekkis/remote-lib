# country-list-js — Remote API Deployment Guide

Quickly turn `country-list-js` into a hosted API service using **remote-lib-proxy**.

## What you get

Deploy once, then call from anywhere:

```js
const countries = createRemoteLibProxy('https://your-app.vercel.app');
const japan = await countries.findByName('Japan');  // remote call
```

All methods auto-exposed:
- `findByIso2(code)`, `findByIso3(code)`
- `findByName(name)`, `findByCapital(name)`, `findByCurrency(code)`
- `findByProvince(province)`, `findByPhoneNbr(nbr)`
- `continents()`, `names()`, `capitals()`, `all`

---

## Deployment

### Option 1: Vercel (recommended)

```bash
# 1. Fork https://github.com/i-rocky/country-list-js
# 2. Clone and add the remote-lib-proxy wrapper
git clone https://github.com/YOUR_USER/country-list-js
cd country-list-js

# 3. Install dependencies
npm install

# 4. Add Vercel files

# Create api/index.js (see below), then:
vercel --prod
```

**`api/index.js`** (Vercel serverless function):

```js
import { vercelHandler } from 'remote-lib-proxy/server';

export const handler = vercelHandler({
  library: '.',  // current directory (country-list-js)
  name: 'Country List API',
  description: 'ISO codes, capitals, currencies, dialing codes'
});
```

*Note: Vercel's Node runtime requires the library to be built first. Add a `build` script to package.json:*

```json
{
  "scripts": {
    "build": "node scripts/build.js"  // if country-list-js needs build
  },
  "vercel": {
    "build": { "env": ["NODE_ENV"] }
  }
}
```

If `country-list-js` has no build step (pure JS), just deploy.

### Option 2: Self-hosted Node

```bash
# In your forked repo
npm install remote-lib-proxy

# Create server.js
node server.js
```

**`server.js`**:

```js
import { createServer } from 'remote-lib-proxy/server';

await createServer({
  library: '.',        // current repo
  port: 3000,
  name: 'My Country API'
}).start();
```

Then access at `http://localhost:3000`.

---

## Customization

### Restrict exposed methods

By default all public methods are exposed. To whitelist:

```js
import { wrapper } from 'remote-lib-proxy/server';

const handler = wrapper({
  library: '.',
  filter: (method) => ['findByIso2', 'findByName', 'names'].includes(method)
});
```

### Add caching (Redis)

```js
import { createServer } from 'remote-lib-proxy/server';
import { cacheMiddleware } from 'your-cache-lib';

const server = await createServer({
  library: '.',
  middleware: [cacheMiddleware({ ttl: 300 })]
});
```

### Rate limiting

```js
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 60_000,
  max: 100  // requests per minute
});

const server = await createServer({
  library: '.',
  middleware: [limiter]
});
```

### Enrich responses

Add custom fields by wrapping methods:

```js
import { createHttpHandler } from 'remote-lib-proxy/server';

const base = createRpcHandler(lib);
const rpc = async (method, args) => {
  const result = await base(method, args);
  // Add timestamp to every response
  result.__served_at = new Date().toISOString();
  return result;
};
```

---

## Forks & future versions

When `country-list-js` updates, just redeploy. The remote-proxy layer stays identical since it introspects dynamically.

### Version mapping

Your deployed API version will match the npm version of your fork. Update `package.json` version and redeploy.

---

## Multiple deployments

- **Production:** `https://countries.yourdomain.com` (Vercel prod)
- **Staging:** `https://staging-countries.vercel.app` (Vercel preview)
- **Regional:** Deploy to multiple regions for lower latency

---

## Cost

- **Vercel Hobby:** Free (100GB bandwidth/month, serverless functions)
- **API calls:** ~few hundred KB each, so ~100,000 calls ≈ 0.1 GB
- **Scaling:** Automatic — Vercel scales with load

For 10,000 calls/day (≈ 300k/month), well within free tier.

---

## Limitations

- **No bulk operations** — call methods individually
- **Single-threaded per function** — Vercel reuses instances, no parallelism
- **Maximum response size:** ~6MB (Vercel limit)

For heavy usage, implement server-side batching:

```js
// Add custom endpoint /batch that accepts array of {method, args}
```

---

## Test your deployment

```bash
# Health
curl https://your-app.vercel.app/health

# Metadata
curl https://your-app.vercel.app/metadata

# Invoke
curl -X POST https://your-app.vercel.app/invoke \
  -H 'Content-Type: application/json' \
  -d '{"method": "findByIso2", "args": ["US"]}'
```

---

## That's it!

Your country data is now available as a service accessible from any language that can make HTTP requests.
