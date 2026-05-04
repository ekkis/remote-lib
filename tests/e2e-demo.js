/**
 * End-to-end demo — server + client
 * This script starts a server and exercises it with client calls
 */

import http from 'http';
import {
  createServer,
  createRpcHandler,
  buildLibraryMetadata,
  createHttpHandler
} from '../src/index.js';

// 1. Define a mock library (self-contained, no deps)
const mockCountryLib = {
  version: '3.1.2-demo',
  
  // Pre-computed dataset for demo
  _all: {
    US: {
      iso2: 'US',
      iso3: 'USA',
      name: 'United States',
      capital: 'Washington, D.C.',
      currency: 'USD',
      currency_symbol: '$',
      continent: 'North America',
      region: 'Americas',
      dialing_code: '+1',
      provinces: [{ name: 'California' }, { name: 'Texas' }]
    },
    CA: {
      iso2: 'CA',
      iso3: 'CAN',
      name: 'Canada',
      capital: 'Ottawa',
      currency: 'CAD',
      currency_symbol: '$',
      continent: 'North America',
      region: 'Americas',
      dialing_code: '+1',
      provinces: [{ name: 'Ontario' }, { name: 'Quebec' }]
    },
    JP: {
      iso2: 'JP',
      iso3: 'JPN',
      name: 'Japan',
      capital: 'Tokyo',
      currency: 'JPY',
      currency_symbol: '¥',
      continent: 'Asia',
      region: 'Asia',
      dialing_code: '+81',
      provinces: [{ name: 'Tokyo' }, { name: 'Osaka' }]
    },
    GB: {
      iso2: 'GB',
      iso3: 'GBR',
      name: 'United Kingdom',
      capital: 'London',
      currency: 'GBP',
      currency_symbol: '£',
      continent: 'Europe',
      region: 'Europe',
      dialing_code: '+44',
      provinces: [{ name: 'England' }, { name: 'Scotland' }]
    }
  },
  
  // Methods (similar to real library)
  findByIso2(code) {
    const upper = code.toUpperCase();
    return this._format(this._all[upper]);
  },
  
  findByIso3(code) {
    const entry = Object.values(this._all).find(c => c.iso3 === code.toUpperCase());
    return entry ? this._format(entry) : undefined;
  },
  
  findByName(name) {
    const entry = Object.values(this._all).find(c => 
      c.name.toLowerCase() === name.toLowerCase()
    );
    return entry ? this._format(entry) : undefined;
  },
  
  findByCapital(capital) {
    const entry = Object.values(this._all).find(c =>
      c.capital.toLowerCase() === capital.toLowerCase()
    );
    return entry ? this._format(entry) : undefined;
  },
  
  findByCurrency(currency) {
    const matches = Object.values(this._all).filter(c => 
      c.currency === currency.toUpperCase()
    ).map(this._format);
    return matches;
  },
  
  findByProvince(province) {
    const matches = Object.values(this._all).filter(c =>
      c.provinces.some(p => p.name.toLowerCase() === province.toLowerCase())
    ).map(this._format);
    return matches;
  },
  
  findByPhoneNbr(phone) {
    // Strip non-digits and match prefix
    const digits = phone.replace(/\D/g, '');
    // Mock: +1 returns US/CA, +44 returns GB, +81 returns JP
    const prefix = digits.length >= 1 ? digits[0] : '';
    const matches = Object.values(this._all).filter(c => 
      c.dialing_code.startsWith('+' + prefix)
    ).map(this._format);
    return matches;
  },
  
  continents() {
    return [...new Set(Object.values(this._all).map(c => c.continent))];
  },
  
  names() {
    return Object.values(this._all).map(c => c.name);
  },
  
  capitals() {
    return Object.values(this._all).map(c => c.capital);
  },
  
  _format(entry) {
    if (!entry) return undefined;
    // Transform like real library does
    return {
      ...entry,
      code: { iso2: entry.iso2, iso3: entry.iso3 },
      currency: {
        code: entry.currency,
        symbol: entry.currency_symbol,
        decimal: 2  // mock
      }
    };
  }
};

// 2. Set up server
const rpc = createRpcHandler(mockCountryLib);
const metadata = buildLibraryMetadata(mockCountryLib, {
  name: 'Country API (Demo)',
  description: 'Demo country data service',
  version: '1.0.0-demo'
});
const handler = createHttpHandler(rpc, metadata);

const PORT = 3456;
const server = http.createServer(handler);

server.listen(PORT, () => {
  console.log(`🚀 Demo server running on http://localhost:${PORT}`);
  
  // 3. Run client demo against our local server
  runDemo().finally(() => {
    console.log('\n✅ Demo complete. Shutting down...');
    server.close();
  });
});

async function runDemo() {
  // Use node-fetch or whatwg fetch
  const fetchImpl = globalThis.fetch || (await import('node-fetch')).default;
  
  const endpoint = `http://localhost:${PORT}`;
  console.log(`\nClient connecting to: ${endpoint}\n`);
  
  // Simple fetch-based client (not using proxy class)
  const invoke = async (method, args = []) => {
    const resp = await fetchImpl(`${endpoint}/invoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method, args })
    });
    return resp.json();
  };
  
  // Get metadata
  const metaResp = await fetchImpl(`${endpoint}/metadata`);
  const meta = await metaResp.json();
  console.log('📚 Library:', meta.metadata.library);
  console.log('📖 Methods:', meta.metadata.methods.join(', '));
  console.log('');
  
  // Test calls
  console.log('--- findByIso2("US") ---');
  let res = await invoke('findByIso2', ['US']);
  console.log('Result:', JSON.stringify(res.result, null, 2));
  
  console.log('\n--- findByName("Japan") ---');
  res = await invoke('findByName', ['Japan']);
  console.log('Capital:', res.result.capital);
  
  console.log('\n--- findByCurrency("USD") ---');
  res = await invoke('findByCurrency', ['USD']);
  console.log('Matches:', res.result.length, res.result.map(c => c.name));
  
  console.log('\n--- continents() ---');
  res = await invoke('continents');
  console.log('Continents:', res.result);
  
  console.log('\n--- findByPhoneNbr("+1") ---');
  res = await invoke('findByPhoneNbr', ['+1']);
  console.log('+1 countries:', res.result.map(c => c.name));
  
  console.log('\n--- names() ---');
  res = await invoke('names');
  console.log('All names:', res.result);
  
  console.log('\n--- Error test: unknown method ---');
  res = await invoke('nonexistent');
  console.log('Error:', JSON.stringify(res, null, 2).slice(0, 200));
  
  console.log('\n--- Error test: invalid args ---');
  res = await invoke('findByIso2', [123]); // should still succeed with coercion
  console.log('Result (code 123 → undefined):', res);
  
  console.log('\n--- Multiple parallel calls ---');
  const codes = ['US', 'CA', 'JP', 'GB'];
  const parallel = await Promise.all(codes.map(c => invoke('findByIso2', [c])));
  console.log('Parallel results:');
  parallel.forEach((p, i) => {
    console.log(`  ${codes[i]}: ${p.success ? p.result.name : 'FAIL'}`);
  });
}

// Error handling
process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
  process.exit(1);
});

process.on('SIGINT', () => {
  console.log('\nInterrupted');
  process.exit(0);
});

console.log('Demo initialized, starting in 1s...');
setTimeout(() => {}, 1000);

export {};
