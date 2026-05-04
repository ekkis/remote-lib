/**
 * Remote Lib Proxy — Main entry point
 * 
 * Usage:
 *   // Server
 *   import { serve } from 'remote-lib-proxy/server';
 *   await serve('country-list-js');
 *   
 *   // Client
 *   import { createRemoteLibProxy } from 'remote-lib-proxy';
 *   const countries = createRemoteLibProxy('https://myapi.vercel.app');
 *   const usa = await countries.findByIso2('US');
 */

// Client exports
export {
  createRemoteLibProxy,
  createLocalProxy,
  RemoteLibraryProxy,
  createDirectProxy
} from './client.js';

// Server exports
export {
  createServer,
  vercelHandler,
  serve
} from './server.js';

// Utility exports (advanced)
export {
  loadLibrary,
  createRpcHandler,
  createHttpHandler,
  buildLibraryMetadata,
  createInstrumentedHandler
} from './adapter.js';

export {
  serialize,
  deserialize,
  formatError,
  formatSuccess,
  getLibraryAPI
} from './utils.js';
