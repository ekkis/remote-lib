/**
 * Vercel Serverless Function — Country List API
 * Deploy: cd examples/country-list-server && vercel --prod
 */

import { createRpcHandler, createHttpHandler, buildLibraryMetadata } from 'remote-lib-proxy/adapter.js';
import { serialize, deserialize, getLibraryAPI } from 'remote-lib-proxy/utils.js';

// Load library lazily on cold start (Vercel reuses instances)
let lib = null;
let rpcHandler = null;
let metadata = null;

async function getLibrary() {
  if (lib) return lib;
  
  try {
    lib = await import('country-list-js');
    lib = lib.default || lib;
  } catch (err) {
    // Fallback to require (CommonJS)
    try {
      const mod = await import('node:fs').then(fs => 
        eval(`require('country-list-js')`)
      );
      lib = mod.default || mod;
    } catch (e2) {
      throw new Error('Failed to load country-list-js. Ensure it is installed.');
    }
  }
  
  rpcHandler = createRpcHandler(lib);
  metadata = buildLibraryMetadata(lib, {
    name: 'Country List API',
    description: 'Country data (ISO codes, capitals, currencies, dialing)',
    version: '3.1.2'
  });
  
  return lib;
}

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  
  const { pathname } = new URL(req.url, 'http://localhost');
  
  try {
    await getLibrary(); // ensure initialized
    
    if (pathname === '/invoke' && req.method === 'POST') {
      let body;
      try {
        body = await new Promise((resolve, reject) => {
          let data = '';
          req.on('data', chunk => data += chunk);
          req.on('end', () => {
            try { resolve(JSON.parse(data)); } 
            catch(e) { reject(e); }
          });
        });
      } catch (err) {
        res.status(400).json({ success: false, error: 'Invalid JSON' });
        return;
      }
      
      const { method, args = [] } = body;
      if (!method || typeof method !== 'string') {
        res.status(400).json({ success: false, error: 'Missing "method" field' });
        return;
      }
      
      const result = await rpcHandler(method, Array.isArray(args) ? args : [args]);
      res.json(result);
    }
    
    else if (pathname === '/metadata' && req.method === 'GET') {
      res.json({ success: true, metadata });
    }
    
    else if (pathname === '/health' && req.method === 'GET') {
      res.json({ status: 'ok', timestamp: new Date().toISOString() });
    }
    
    else {
      res.status(404).json({ 
        success: false, 
        error: 'Not found. Endpoints: /invoke (POST), /metadata (GET), /health (GET)' 
      });
    }
  } catch (err) {
    res.status(500).json({ 
      success: false, 
      error: err.message,
      ...(process.env.NODE_ENV === 'development' ? { stack: err.stack } : {})
    });
  }
}
