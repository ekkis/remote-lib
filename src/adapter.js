/**
 * Library Adapter — Dynamically wraps any CommonJS/ESM library
 * Exposes its methods as RPC-callable functions
 */

import { serialize, deserialize, formatError, formatSuccess, getLibraryAPI } from './utils.js';

/**
 * Load a library module dynamically
 * @param {string} modulePath - Path to the module (file path or npm package)
 * @param {object} options - { esm: boolean, require: function }
 */
export async function loadLibrary(modulePath, options = {}) {
  try {
    // Try ESM import first if explicitly requested
    if (options.esm) {
      const mod = await import(modulePath);
      return mod.default || mod;
    }
    
    // Use provided require (for serverless where require is available)
    if (options.require) {
      const mod = options.require(modulePath);
      return mod.default || mod;
    }
    
    // Fallback: try dynamic import (works for ESM packages with .mjs or package.json "type":"module")
    try {
      const mod = await import(modulePath);
      return mod.default || mod;
    } catch (e) {
      // If dynamic import fails, try require (CommonJS) if available
      if (typeof require !== 'undefined' && require) {
        return require(modulePath);
      }
      throw new Error(`Cannot load library '${modulePath}'. Ensure it's installed or provide absolute path.`);
    }
  } catch (err) {
    throw new Error(`Failed to load library '${modulePath}': ${err.message}`);
  }
}

/**
 * Create an RPC handler that can execute methods on a library instance
 * @param {object} lib - The loaded library object
 * @returns {function} - RPC handler: async (ctx, method, args) => result
 */
export function createRpcHandler(lib) {
  // Pre-scan API
  const api = getLibraryAPI(lib);
  
  return async function invoke(method, args = []) {
    // Convert deserialized args
    const deserializedArgs = args.map(deserialize);
    
    // Check if method exists
    if (!(method in lib)) {
      throw new Error(`Method '${method}' not found. Available: ${Object.keys(api).join(', ')}`);
    }
    
    const fn = lib[method];
    
    // Verify it's callable
    if (typeof fn !== 'function') {
      throw new Error(`'${method}' is not a function`);
    }
    
    try {
      // Call with lib as context (this), in case methods use `self` pattern
      const result = fn.apply(lib, deserializedArgs);
      
      // Handle both sync and async
      const resolved = result instanceof Promise 
        ? await result 
        : result;
      
      return formatSuccess(resolved);
    } catch (err) {
      throw err; // Let wrapper format it
    }
  };
}

/**
 * Build full library metadata: API surface + methods
 */
export function buildLibraryMetadata(lib, { name, version, description, includeProperties = false } = {}) {
  const api = getLibraryAPI(lib, { includeProperties });
  const methods = Object.keys(api).filter(k => api[k].type === 'method');
  const properties = Object.keys(api).filter(k => api[k].type === 'property');
  
  return {
    library: name || 'Unknown',
    version: version || '1.0.0',
    description: description || 'A remote-exposed library',
    methods,
    properties,
    methodDetails: api,
    totalMethods: methods.length,
    totalProperties: properties.length
  };
}

/**
 * Create a Vercel/Express request handler
 * Routes POST /invoke → RPC call
 *       GET  /metadata → library info
 */
export function createHttpHandler(rpcHandler, metadata) {
  return async function handler(req, res) {
    const { pathname } = new URL(req.url, 'http://localhost');
    
    // CORS headers for all responses
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Content-Type', 'application/json');
    
    if (req.method === 'OPTIONS') {
      res.writeHead(200);
      res.end();
      return;
    }
    
    try {
      if (pathname === '/invoke' && req.method === 'POST') {
        let body;
        if (req.body) {
          body = req.body;
        } else {
          body = await new Promise((resolve, reject) => {
            let data = '';
            req.on('data', chunk => data += chunk);
            req.on('end', () => {
              try { resolve(JSON.parse(data)); } 
              catch(e) { reject(e); }
            });
          });
        }
        
        const { method, args = [] } = body;
        
        if (!method || typeof method !== 'string') {
          res.writeHead(400);
          res.end(JSON.stringify({ success: false, error: 'Missing or invalid "method" field' }));
          return;
        }
        
        const result = await rpcHandler(method, Array.isArray(args) ? args : [args]);
        res.writeHead(200);
        res.end(JSON.stringify(result));
      }
      
      else if (pathname === '/metadata' && req.method === 'GET') {
        res.writeHead(200);
        res.end(JSON.stringify({
          success: true,
          metadata
        }));
      }
      
      else if (pathname === '/health' && req.method === 'GET') {
        res.writeHead(200);
        res.end(JSON.stringify({ status: 'ok', timestamp: new Date().toISOString() }));
      }
      
      else {
        res.writeHead(404);
        res.end(JSON.stringify({ 
          success: false, 
          error: 'Not found. Available: /invoke (POST), /metadata (GET), /health (GET)' 
        }));
      }
    } catch (err) {
      res.writeHead(500);
      res.end(JSON.stringify(formatError(err)));
    }
  };
}

/**
 * Wrapper that tracks calls (for stats/logging)
 */
export function createInstrumentedHandler(rpcHandler, options = {}) {
  const { logger = console, enableStats = true } = options;
  const stats = { totalCalls: 0, methodCalls: {}, errors: 0 };
  
  return async function instrumented(method, args) {
    stats.totalCalls++;
    stats.methodCalls[method] = (stats.methodCalls[method] || 0) + 1;
    
    try {
      const start = Date.now();
      const result = await rpcHandler(method, args);
      const duration = Date.now() - start;
      
      if (enableStats) {
        logger.debug(`[remote-lib] ${method} ${JSON.stringify(args)} → ${duration}ms`);
      }
      
      return result;
    } catch (err) {
      stats.errors++;
      logger.error(`[remote-lib] ${method} ERROR: ${err.message}`);
      throw err;
    }
  };
}
