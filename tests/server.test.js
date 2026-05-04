/**
 * Tests — Server and client functionality
 * Run: npm test (node --test tests/*.test.js)
 */

import { describe, it, before, after, mock } from 'node:test';
import assert from 'node:assert';
import {
  loadLibrary,
  createRpcHandler,
  buildLibraryMetadata,
  createHttpHandler,
  serialize,
  deserialize
} from '../src/index.js';

// Mock a simple library for testing
const mockLib = {
  add(a, b) { return a + b; },
  greet(name) { return `Hello, ${name}!`; },
  async delay(ms) { return new Promise(r => setTimeout(() => r(ms), ms)); },
  version: '1.0.0',
  secret: 'should-not-be-exposed',
  
  // Complex return
  getUser() {
    return {
      id: 1,
      name: 'Test',
      roles: ['admin', 'user'],
      meta: { created: new Date(), tags: ['a', 'b'] }
    };
  }
};

describe('Adapter', () => {
  describe('getLibraryAPI', () => {
    it('should discover methods', () => {
      const api = buildLibraryMetadata(mockLib, { name: 'TestLib' });
      assert.ok(api.methods.includes('add'));
      assert.ok(api.methods.includes('greet'));
      assert.ok(api.methods.includes('delay'));
    });
    
    it('should not expose private properties by default', () => {
      const api = buildLibraryMetadata(mockLib);
      assert.ok(!api.properties.some(p => p === 'secret'));
    });
    
    it('should include metadata', () => {
      const meta = buildLibraryMetadata(mockLib, { name: 'MyLib', version: '2.0.0' });
      assert.strictEqual(meta.library, 'MyLib');
      assert.strictEqual(meta.version, '2.0.0');
      assert.strictEqual(meta.totalMethods, 4);
    });
  });
  
  describe('createRpcHandler', () => {
    let invoke;
    
    before(() => {
      invoke = createRpcHandler(mockLib);
    });
    
    it('should call methods with args', async () => {
      const result = await invoke('add', [2, 3]);
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.result, 5);
    });
    
    it('should handle async methods', async () => {
      const result = await invoke('delay', [10]);
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.result, 10);
    });
    
    it('should error on unknown method', async () => {
      try {
        await invoke('nonexistent');
        assert.fail('Should throw');
      } catch (err) {
        assert.match(err.message, /Method 'nonexistent'/);
      }
    });
    
    it('should serialize complex return values', async () => {
      const result = await invoke('getUser', []);
      assert.ok(result.success);
      const user = result.result;
      assert.strictEqual(user.id, 1);
      assert.ok(Array.isArray(user.roles));
      assert.ok(user.meta.created.__type === 'Date');
    });
  });
  
  describe('serialize/deserialize', () => {
    it('should handle Date', () => {
      const d = new Date('2024-01-01T00:00:00Z');
      const ser = serialize(d);
      assert.ok(ser.__type === 'Date');
      const des = deserialize(ser);
      assert.ok(des instanceof Date);
      assert.strictEqual(des.toISOString(), d.toISOString());
    });
    
    it('should handle Buffer', () => {
      const buf = Buffer.from('hello');
      const ser = serialize(buf);
      assert.ok(ser.__type === 'Buffer');
      const des = deserialize(ser);
      assert.ok(Buffer.isBuffer(des));
      assert.strictEqual(des.toString(), 'hello');
    });
    
    it('should handle nested objects', () => {
      const obj = { a: 1, b: { c: [1,2,3] } };
      const ser = serialize(obj);
      const des = deserialize(ser);
      assert.deepStrictEqual(des, obj);
    });
  });
});

describe('HTTP Handler', () => {
  let handler;
  
  before(() => {
    const rpc = createRpcHandler(mockLib);
    const meta = buildLibraryMetadata(mockLib, { name: 'Test' });
    handler = createHttpHandler(rpc, meta);
  });
  
  it('should handle /metadata', async () => {
    const mockReq = { method: 'GET', url: '/metadata', body: null };
    const mockRes = {
      setHeader: () => {},
      writeHead: function(code) { this.statusCode = code; },
      end: function(body) { this.body = body; }
    };
    
    await handler(mockReq, mockRes);
    assert.strictEqual(mockRes.statusCode, 200);
    assert.ok(JSON.parse(mockRes.body).success);
    assert.ok(JSON.parse(mockRes.body).metadata.library === 'Test');
  });
  
  it('should handle /health', async () => {
    const mockReq = { method: 'GET', url: '/health', body: null };
    const mockRes = {
      setHeader: () => {},
      writeHead: function(code) { this.statusCode = code; },
      end: function(body) { this.body = body; }
    };
    
    await handler(mockReq, mockRes);
    assert.strictEqual(mockRes.statusCode, 200);
    assert.strictEqual(JSON.parse(mockRes.body).status, 'ok');
  });
  
  it('should handle POST /invoke', async () => {
    const mockReq = {
      method: 'POST',
      url: '/invoke',
      body: { method: 'add', args: [10, 20] }
    };
    const mockRes = {
      setHeader: () => {},
      writeHead: function(code) { this.statusCode = code; },
      end: function(body) { this.body = body; }
    };
    
    await handler(mockReq, mockRes);
    assert.strictEqual(mockRes.statusCode, 200);
    assert.strictEqual(JSON.parse(mockRes.body).success, true);
    assert.strictEqual(JSON.parse(mockRes.body).result, 30);
  });
  
  it('should return 404 for unknown path', async () => {
    const mockReq = { method: 'GET', url: '/unknown', body: null };
    const mockRes = {
      setHeader: () => {},
      writeHead: function(code) { this.statusCode = code; },
      end: function(body) { this.body = body; }
    };
    
    await handler(mockReq, mockRes);
    assert.strictEqual(mockRes.statusCode, 404);
  });
});

console.log('\n✅ All tests defined. Run with: npm test');
