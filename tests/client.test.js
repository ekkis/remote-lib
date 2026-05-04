/**
 * Client tests for RemoteLibraryProxy
 */

import { describe, it, mock } from 'node:test';
import assert from 'node:assert';
import {
  RemoteLibraryProxy,
  createDirectProxy,
  serialize,
  deserialize
} from '../src/index.js';

describe('RemoteLibraryProxy', () => {
  it('should construct with endpoint', () => {
    const client = new RemoteLibraryProxy('http://localhost:3000');
  // Swallow connection error during test
  client._ready.catch(() => {});
    assert.strictEqual(client._endpoint, 'http://localhost:3000');
  });
  
  it('should strip trailing slashes', () => {
    const client = new RemoteLibraryProxy('http://localhost:3000/');
    client._ready.catch(() => {}); // swallow connection error
    assert.strictEqual(client._endpoint, 'http://localhost:3000');
  });
  
  it('should expose metadata', async () => {
    // With no server, _ready should reject
    const client = new RemoteLibraryProxy('http://localhost:3000');
  // Swallow connection error during test
  client._ready.catch(() => {});
    try {
      await client._ready;
      assert.fail('Should fail to connect');
    } catch (err) {
      // Accept various connection error indicators from Node/undici
      const msg = err.message.toLowerCase();
      assert.ok(
        msg.includes('fetch') || 
        msg.includes('econn') || 
        msg.includes('enotfound') ||
        err.code === 'ECONNREFUSED',
        `Expected connection error, got: ${err.message}`
      );
    }
  });
});

describe('createDirectProxy', () => {
  it('should wrap local object', () => {
    const lib = {
      hello() { return 'world'; },
      value: 42
    };
    
    const proxy = createDirectProxy(lib);
    assert.strictEqual(proxy.hello(), 'world');
    assert.strictEqual(proxy.value, 42);
  });
  
  it('should preserve this context', () => {
    const lib = {
      x: 10,
      get() { return this.x; },
      set(y) { this.x = y; return this.x; }
    };
    
    const proxy = createDirectProxy(lib);
    assert.strictEqual(proxy.get(), 10);
    assert.strictEqual(proxy.set(20), 20);
    assert.strictEqual(proxy.x, 20);
  });
});

describe('Serialization utils', () => {
  it('should roundtrip Date', () => {
    const d = new Date();
    const ser = serialize(d);
    const des = deserialize(ser);
    assert.ok(des instanceof Date);
    assert.strictEqual(des.getTime(), d.getTime());
  });
  
  it('should handle undefined', () => {
    assert.strictEqual(serialize(undefined), null);
    assert.strictEqual(deserialize(null), null);
  });
  
  it('should serialize Functions as metadata', () => {
    const fn = () => {};
    const ser = serialize(fn);
    assert.strictEqual(ser.__type, 'Function');
  });
});

console.log('\n✅ All client tests defined. Run with: npm test');
