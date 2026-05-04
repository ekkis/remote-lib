# Remote Library Proxy 📡

Turn any Node.js library into a remote API service. Deploy on Vercel/Cloudflare/Node and call methods from anywhere via a local proxy object.

```js
// Server (deploy to Vercel)
import { serve } from 'remote-lib-proxy/server';
await serve('country-list-js');  // automatically loads & exposes

// Client (any environment)
import { createRemoteLibProxy } from 'remote-lib-proxy';
const countries = createRemoteLibProxy('https://my-app.vercel.app');
const usa = await countries.findByIso2('US');  // remote call
console.log(usa.name); // "United States"
```

**Zero boilerplate** — the entire library API is auto-exposed. No manual endpoint definitions.

---

## Features

- **Auto-discovery** — introspection of all public methods
- **Universal client** — Proxy object feels like local library
- **Serverless-ready** — Vercel/Cloudflare/Edge compatible
- **Type-safe** — preserves method arity (can generate TS types)
- **CORS-enabled** — works from browser or Node
- **Health + Metadata** — `/health` and `/metadata` endpoints
- **Error wrapping** — remote errors surface as local exceptions
- **Request timeout** — configurable per-client
- **Batteries included** — example server for `country-list-js`

---

## Quick Start

### 1. Install

```bash
npm install remote-lib-proxy
```

### 2. Create server

Create `api/index.js` (Vercel serverless function):

```js
import { vercelHandler } from 'remote-lib-proxy/server';

export const handler = vercelHandler({
  library: 'country-list-js',
  name: 'Country API',
  description: 'Country data via remote proxy'
});
```

Deploy:
```bash
cd examples/country-list-server
vercel --prod
```

### 3. Use client

```js
import { createRemoteLibProxy } from 'remote-lib-proxy';

const countries = createRemoteLibProxy('https://your-app.vercel.app');

// These calls happen remotely, but API is local
const japan = await countries.findByName('Japan');
const byPhone = await countries.findByPhoneNbr('+81');
const allNames = await countries.names();

console.log(japan);
```

---

## How It Works

```
┌────────────┐                      ┌──────────────┐
│   Client   │                      │ Vercel Edge │
│ (Browser)  │                      │  / Node.js  │
└─────┬──────┘                      └──────┬───────┘
      │  invoke('findByIso2', ['US'])      │
      ├────────────────────────────────────►│
      │  POST /invoke { method, args }     │  ↓ loadLibrary('country-list-js')
      │                                    │  ↓ rpcHandler(method, args)
      │                     JSON response  │  ↓ return serialize(result)
      │◄───────────────────────────────────┤
      └  deserialize → returns country object
```

1. **Server** loads target library once at startup
2. **RPC handler** maps method names → library function calls
3. **HTTP layer** receives POST `/invoke`, dispatches to RPC
4. **Client** is a `Proxy` — method calls auto-translated to HTTP
5. **Result** deserialized & returned as if local

---

## API Reference

### Server: `createServer(config)` → { handler, metadata, rpc }

```js
import { createServer } from 'remote-lib-proxy/server';

const server = await createServer({
  library: 'country-list-js',   // npm package name or absolute path
  name: 'Country Data API',
  version: '1.0.0',
  port: 3000
});

await server.start(); // starts node:http server
```

**Config options:**

| Option | Type | Description |
|--------|------|-------------|
| `library` | `string` | **Required.** NPM package name or absolute path to `.js` file |
| `libraryObject` | `object` | Pre-loaded library object (alternative to `library`) |
| `name` | `string` | Display name in metadata |
| `description` | `string` | Description |
| `version` | `string` | Version string |
| `port` | `number` | Port for local dev (ignored on Vercel) |
| `enableCors` | `boolean` | Add CORS headers (default: true) |
| `enableLogging` | `boolean` | Log requests (default: true) |
| `enableInstrumentation` | `boolean` | Track call stats (default: true) |

---

### Vercel Deployment

Export `handler` from `api/index.js`:

```js
// api/index.js
import { vercelHandler } from 'remote-lib-proxy/server';

export const handler = vercelHandler({
  library: 'country-list-js',
  name: 'Country API'
});
```

Deploy with Vercel CLI:

```bash
cd examples/country-list-server
vercel --prod
```

---

### Client: `createRemoteLibProxy(endpoint, options)`

```js
const countries = createRemoteLibProxy('https://api.example.com');
```

**Options:**

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `timeoutMs` | `number` | `10000` | Request timeout in ms |
| `onError` | `(err) => void` | `console.error` | Error callback |
| `fetchImpl` | `fetch` | `globalThis.fetch` | Custom fetch (for Node <18, cross-fetch) |

---

### Client: Methods

All methods from the remote library are available as async functions:

```js
const result = await countries.findByIso2('US');  // returns country object
const list = await countries.names();             // returns array
```

**Special properties:**

| Property | Type | Description |
|----------|------|-------------|
| `info` | `object` | Library metadata from `/metadata` |
| `methods` | `string[]` | List of available method names |
| `_endpoint` | `string` | Base URL |

---

### Endpoints (Server)

| Path | Method | Body | Description |
|------|--------|------|-------------|
| `/invoke` | POST | `{ method, args }` | Execute a method |
| `/metadata` | GET | — | Library info |
| `/health` | GET | — | Health check `{status: 'ok'}` |

---

## Data Types & Serialization

The proxy handles these types automatically:

| Type | Transit | Notes |
|------|---------|-------|
| `string`, `number`, `boolean` | JSON | Direct |
| `Array` | JSON | Recursive |
| `Plain Object` | JSON | Recursive |
| `Date` | JSON `{__type:'Date', value:ISO}` | Reconstructed |
| `Buffer` | JSON `{__type:'Buffer', value:base64}` | Reconstructed |
| `Function` | JSON `{__type:'Function'}` | Cannot transmit |

> Circular references are replaced with `{__type:'Circular'}` on serialization.

---

## Error Handling

Remote errors throw as JavaScript exceptions:

```js
try {
  await countries.findByIso2('INVALID');
} catch (err) {
  console.error(err.message); // "Method failed...' 
}
```

Development mode includes stack traces in the error response (set `NODE_ENV=development` on server).

---

## Caching & Performance

- **Server-side:** Library loaded once at cold start (Vercel reuses instances)
- **Metadata:** Cached on client after first `/metadata` call
- **No request batching** — each method call = 1 HTTP request

For high-frequency calls, batch them:

```js
// Instead of 100 individual calls...
await Promise.all([
  countries.findByIso2('US'),
  countries.findByIso2('CA'),
  // ...
]);
```

---

## Security

- **No code execution** — server only calls pre-loaded library methods
- **Arbitrary method access** — all public methods are exposed. To restrict:
  ```js
  const rpc = createRpcHandler(lib);
  // Wrap rpc to filter method names
  ```
- **CORS** — `Access-Control-Allow-Origin: *` (configure for your domain)
- **Rate limiting** — add middleware before server.start({ middleware: rateLimiter })
- **HTTPS** — always use HTTPS in production

---

## Limitations

1. **No property mutation** — the proxy is read-only (can't `countries.foo = 'bar'`)
2. **No streaming** — single-request/response pattern
3. **Cold starts** — Vercel functions have ~100ms latency on first request
4. **Max payload** — Vercel: 6MB response limit. Not suitable for huge data.
5. **No file uploads** — design is for method calls, not multipart uploads

---

## Examples

### Full Vercel project

```js
// examples/country-list-server/api/index.js
import { vercelHandler } from 'remote-lib-proxy';

export const handler = vercelHandler({
  library: 'country-list-js',
  name: 'Country API',
  description: 'ISO codes, capitals, currencies'
});
```

### Custom library

```js
// my-lib/index.js — your own library
export function add(a, b) { return a + b; }
export function mul(a, b) { return a * b; }

// Server
await createServer({ library: './my-lib/index.js' }).start();

// Client
const api = createRemoteLibProxy('http://localhost:3000');
console.log(await api.add(2, 3)); // 5
```

### From browser (React)

```jsx
import { createRemoteLibProxy } from 'remote-lib-proxy';

const countries = createRemoteLibProxy('https://api.vercel.app');

export default function App() {
  const [usa, setUsa] = useState(null);
  
  useEffect(() => {
    countries.findByIso2('US').then(setUsa);
  }, []);
  
  return <div>{usa?.name}</div>;
}
```

---

## Development

```bash
# Install deps
npm install

# Run demo locally
node examples/client-demo.js

# Start example server (in another terminal)
node examples/country-list-server/api.js

# Run tests
npm test
```

---

## Publishing your own instance

1. Fork this repo or create new project
2. Pick your library target
3. Deploy to Vercel:

```bash
vercel init
vercel --prod
```

4. Share endpoint: `https://your-app.vercel.app`

Clients connect with:

```js
const proxy = createRemoteLibProxy('https://your-app.vercel.app');
```

---

## License

MIT — free to use, modify, deploy.

---

## Related

- [country-list-js](https://github.com/i-rocky/country-list-js) — example library
- [Vercel Serverless Functions](https://vercel.com/docs/functions)
- [Remote Procedure Call (RPC)](https://en.wikipedia.org/wiki/Remote_procedure_call)
