#!/usr/bin/env node

/**
 * Remote Library Proxy — Quick Start Demo
 * 
 * This demonstrates the full server + client flow using an **in-memory mock library**
 * (no external dependencies required).
 * 
 * Run: node tests/demo.js
 */

import http from 'http';
import { createRpcHandler, createHttpHandler, buildLibraryMetadata } from './src/index.js';

// ============================================
// 1. Mock library (simulates country-list-js)
// ============================================

const geoLib = {
  version: '1.0.0',
  
  countries: {
    USA: { code: 'US', name: 'United States', capital: 'Washington, D.C.', continent: 'North America', currency: 'USD' },
    CAN: { code: 'CA', name: 'Canada', capital: 'Ottawa', continent: 'North America', currency: 'CAD' },
    JPN: { code: 'JP', name: 'Japan', capital: 'Tokyo', continent: 'Asia', currency: 'JPY' },
    GBR: { code: 'GB', name: 'United Kingdom', capital: 'London', continent: 'Europe', currency: 'GBP' }
  },
  
  findByCode(code) {
    return Object.values(this.countries).find(c => c.code === code.toUpperCase());
  },
  
  findByContinent(continent) {
    return Object.values(this.countries).filter(
      c => c.continent.toLowerCase() === continent.toLowerCase()
    );
  },
  
  listCodes() {
    return Object.values(this.countries).map(c => c.code);
  },
  
  async random() {
    const codes = this.listCodes();
    // Simulate async
    await new Promise(r => setTimeout(r, 10));
    return codes[Math.floor(Math.random() * codes.length)];
  }
};

// ============================================
// 2. Build RPC + HTTP server
// ============================================

const rpc = createRpcHandler(geoLib);
const meta = buildLibraryMetadata(geoLib, {
  name: 'Geo API (Mock)',
  description: 'Demo library exposing country data'
});

const handler = createHttpHandler(rpc, meta);

const PORT = 3999;
const server = http.createServer(handler);

server.listen(PORT, async () => {
  console.log(`🎯 Demo server running at http://localhost:${PORT}`);
  console.log('');
  
  await runClientDemo();
  
  console.log('');
  console.log('🧹 Shutting down...');
  server.close();
});

// ============================================
// 3. Client demo (raw fetch)
// ============================================

async function invoke(method, args = []) {
  const resp = await fetch(`http://localhost:${PORT}/invoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ method, args })
  });
  return resp.json();
}

async function runClientDemo() {
  console.log('📡 Testing remote calls via HTTP POST:\n');
  
  // Health check
  const health = await fetch(`http://localhost:${PORT}/health`).then(r => r.json());
  console.log(`✓ Health: ${health.status}`);
  
  // Metadata
  const metaResp = await fetch(`http://localhost:${PORT}/metadata`).then(r => r.json());
  console.log(`✓ Library: ${metaResp.metadata.library} v${metaResp.metadata.version}`);
  console.log(`✓ Methods: ${metaResp.metadata.methods.join(', ')}\n`);
  
  // 1. Synchronous lookup
  console.log('1. findByCode("JP") →');
  const r1 = await invoke('findByCode', ['JP']);
  console.log('   ', r1.result.name, '(' + r1.result.code + ') —', r1.result.capital);
  
  // 2. Array return
  console.log('\n2. findByContinent("asia") →');
  const r2 = await invoke('findByContinent', ['asia']);
  console.log('   ', r2.result.map(c => c.name).join(', '));
  
  // 3. List codes
  console.log('\n3. listCodes() →');
  const r3 = await invoke('listCodes');
  console.log('   ', r3.result);
  
  // 4. Async with await
  console.log('\n4. random() (async) →');
  const r4 = await invoke('random');
  console.log('   ', r4.result, '(random country code)');
  
  // 5. Error handling
  console.log('\n5. Invalid method test →');
  const r5 = await invoke('nonexistent');
  console.log('   success:', r5.success, '| error:', r5.success ? 'none' : (r5.error?.message || r5.error || 'unknown'));
  
  console.log('\n✅ All demo calls completed!');

  // 6. Show what the client proxy would look like
  console.log('\n\n📦 Client proxy usage (conceptual):\n');
  console.log(`
const api = createRemoteLibProxy('http://localhost:${PORT}');
const japan = await api.findByCode('JP');
console.log(japan.name); // "Japan"
  `.trim());
}

process.on('unhandledRejection', (e) => {
  console.error('Unhandled:', e);
  process.exit(1);
});
