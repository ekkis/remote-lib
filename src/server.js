/**
 * Remote Library Server — HTTP API gateway for any Node library
 * Deploy to Vercel, Cloudflare Workers, or run as Express server
 */

import { createRpcHandler, createHttpHandler, loadLibrary, createInstrumentedHandler, buildLibraryMetadata } from './adapter.js';
import cors from 'cors';

/**
 * Create an Express-compatible handler with optional middleware
 * @param {object} config - Configuration
 * @returns {object} - { handler: expressHandler, rpc, metadata }
 */
export async function createServer(config = {}) {
  const {
    library: libraryPath,
    libraryObject: preloadedLib,
    port = process.env.PORT || 3000,
    enableCors = true,
    enableLogging = true,
    enableInstrumentation = true
  } = config;
  
  // Load the library
  let lib;
  if (preloadedLib) {
    lib = preloadedLib;
  } else if (!libraryPath) {
    throw new Error('Either libraryPath or libraryObject must be provided');
  } else {
    // Dynamic import for ESM compatibility
    try {
      lib = await import(libraryPath);
      lib = lib.default || lib;
    } catch (e) {
      // Try CommonJS require in eval mode
      try {
        LibClass = eval(`require('${libraryPath}')`);
        lib = LibClass.default || LibClass;
      } catch (e2) {
        throw new Error(`Failed to load library '${libraryPath}': ${e2.message}`);
      }
    }
  }
  
  // Build metadata
  const metadata = buildLibraryMetadata(lib, {
    name: config.name || 'Remote Library',
    version: config.version || '1.0.0',
    description: config.description || 'A library exposed via remote-lib-proxy'
  });
  
  // Create RPC handler
  let rpcHandler = createRpcHandler(lib);
  
  // Instrument if requested
  if (enableInstrumentation) {
    rpcHandler = createInstrumentedHandler(rpcHandler, { 
      logger: enableLogging ? console : null 
    });
  }
  
  // HTTP handler
  const httpHandler = createHttpHandler(rpcHandler, metadata);
  
  return {
    library: lib,
    rpc: rpcHandler,
    metadata,
    handler: httpHandler,
    
    /**
     * Start Express-compatible server
     */
    async start(serverImpl = null) {
      const handler = (req, res) => {
        // Mock request/response objects for our handler
        const mockReq = {
          method: req.method,
          url: req.url,
          body: req.body,
          on: () => {}, // noop for events
          pipe: () => {}
        };
        
        // Intercept res.json
        const originalJson = res.json.bind(res);
        res.json = function(body) {
          originalJson(body);
        };
        
        return httpHandler(mockReq, res);
      };
      
      if (serverImpl) {
        // Use provided Express/Fastify instance
        serverImpl.use(enableCors ? cors() : null);
        serverImpl.all('*', handler);
      } else {
        // Use node:http
        const http = await import('http');
        const server = http.createServer(handler);
        
        if (enableCors) {
          server.on('request', (req, res, next) => {
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            if (req.method === 'OPTIONS') {
              res.statusCode = 204;
              res.end();
            } else {
              next();
            }
          });
        }
        
        server.listen(port, () => {
          console.log(`🚀 Remote Library Proxy listening on http://localhost:${port}`);
          console.log(`📚 Library: ${metadata.library} v${metadata.version}`);
          console.log(`🔧 Methods: ${metadata.methods.join(', ')}`);
        });
        
        return server;
      }
    }
  };
}

/**
 * Vercel serverless function exporter
 */
export function vercelHandler(config) {
  return async (req, res) => {
    const server = await createServer(config);
    return server.handler(req, res);
  };
}

/**
 * Default export for quick setup
 */
export async function serve(libraryPath, options = {}) {
  const server = await createServer({ libraryPath, ...options });
  return server.start();
}
