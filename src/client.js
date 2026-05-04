/**
 * Remote Library Client — Local proxy object
 * Call library methods as if they were local, but they execute remotely
 */

import { deserialize } from './utils.js';

const DEFAULT_ENDPOINT = process.env.REMOTE_LIB_ENDPOINT || 'http://localhost:3000';

/**
 * RemoteLibraryProxy — a Proxy that intercepts all method calls
 * and sends them to the remote API
 */
export class RemoteLibraryProxy {
  /**
   * @param {string} endpoint - Base URL of the remote API (e.g., https://myapi.vercel.app)
   * @param {object} options - { timeoutMs, onError, fetchImpl }
   */
  constructor(endpoint = DEFAULT_ENDPOINT, options = {}) {
    this._endpoint = endpoint.replace(/\/+$/, ''); // strip trailing slashes
    this._timeout = options.timeoutMs || 10000;
    this._onError = options.onError || ((err) => console.error('RemoteLib error:', err));
    this._fetch = options.fetchImpl || fetch;
    this._metadata = null;
    
    // Cache metadata on first request
    this._ready = this._loadMetadata();
  }
  
  /**
   * Load library metadata from /metadata endpoint
   */
  async _loadMetadata() {
    try {
      const resp = await this._fetch(`${this._endpoint}/metadata`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      if (data.success) {
        this._metadata = data.metadata;
      } else {
        throw new Error(data.error?.message || 'Metadata fetch failed');
      }
    } catch (err) {
      this._onError(err);
      throw err;
    }
  }
  
  /**
   * Wait until metadata is loaded (optional, for eager loading)
   */
  async connect() {
    await this._ready;
    return this;
  }
  
  /**
   * Get library info
   */
  get info() {
    return this._metadata;
  }
  
  /**
   * List available methods
   */
  get methods() {
    return this._metadata?.methods || [];
  }
  
  /**
   * invoke — low-level RPC call
   * @param {string} method - Method name
   * @param {Array} args - Arguments array
   */
  async invoke(method, args = []) {
    await this._ready;
    
    // Validate method exists
    if (this._metadata && !this._metadata.methods.includes(method)) {
      console.warn(`Method '${method}' not in metadata — may still work if server supports it`);
    }
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this._timeout);
    
    try {
      const resp = await this._fetch(`${this._endpoint}/invoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method, args }),
        signal: controller.signal
      });
      
      clearTimeout(timeout);
      
      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}));
        throw new Error(errBody.error?.message || `HTTP ${resp.status}`);
      }
      
      const data = await resp.json();
      
      if (!data.success) {
        throw new Error(data.error?.message || 'Remote call failed');
      }
      
      return deserialize(data.result);
    } catch (err) {
      if (err.name === 'AbortError') {
        err.message = 'Request timeout';
      }
      this._onError(err);
      throw err;
    }
  }
}

/**
 * Create a Proxy that forwards property access to remote calls
 * This makes the remote library feel like a local object
 */
export function createRemoteLibProxy(endpoint, options = {}) {
  const client = new RemoteLibraryProxy(endpoint, options);
  
  return new Proxy(client, {
    get(target, prop, receiver) {
      // Built-in properties
      if (prop in target) {
        return Reflect.get(target, prop, receiver);
      }
      
      // Return async function that calls remote method
      return (...args) => target.invoke(prop, args);
    },
    
    set(target, prop, value) {
      // Remote properties not supported (read-only API)
      console.warn(`Cannot set property '${prop}' on remote library proxy`);
      return false;
    },
    
    has(target, prop) {
      return (prop in target) || (target._metadata?.methods?.includes(prop));
    },
    
    ownKeys(target) {
      const own = Reflect.ownKeys(target);
      const methodKeys = (target._metadata?.methods || []).map(m => m);
      return [...new Set([...own, ...methodKeys])];
    },
    
    getOwnPropertyDescriptor(target, prop) {
      if (prop in target) {
        return Reflect.getOwnPropertyDescriptor(target, prop);
      }
      if (target._metadata?.methods?.includes(prop)) {
        return {
          configurable: true,
          enumerable: true,
          writable: false,
          value: (...args) => target.invoke(prop, args)
        };
      }
      return undefined;
    }
  });
}

/**
 * Convenience: create proxy from library name (for local dev)
 * This is for testing when you have the library installed locally
 */
export async function createLocalProxy(libraryName, options = {}) {
  try {
    // Try to require the library locally
    let lib;
    if (typeof require !== 'undefined') {
      lib = require(libraryName);
    } else {
      // Dynamic import for ESM
      lib = (await import(libraryName)).default || await import(libraryName);
    }
    
    // Wrap in a mock proxy that calls directly
    return createDirectProxy(lib);
  } catch (err) {
    throw new Error(`Cannot load local library '${libraryName}': ${err.message}`);
  }
}

/**
 * Direct in-process proxy (for testing)
 */
export function createDirectProxy(lib) {
  return new Proxy(lib, {
    get(target, prop) {
      const value = target[prop];
      if (typeof value === 'function') {
        return (...args) => value.apply(target, args);
      }
      return value;
    }
  });
}


