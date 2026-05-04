/**
 * Remote Library Proxy — Core utilities
 * Handles serialization, error formatting, and method introspection
 */

/**
 * Serialize return values for JSON transport
 * Handles circular refs, Buffers, Dates, etc.
 */
export function serialize(value) {
  if (value === undefined) return null;
  if (value === null) return null;
  
  // Simple types pass through
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  
  // Date
  if (value instanceof Date) {
    return { __type: 'Date', value: value.toISOString() };
  }
  
  // Buffer
  if (Buffer.isBuffer(value)) {
    return { __type: 'Buffer', value: value.toString('base64'), encoding: 'base64' };
  }
  
  // Array
  if (Array.isArray(value)) {
    return value.map(serialize);
  }
  
  // Plain object
  if (typeof value === 'object') {
    const result = {};
    for (const [k, v] of Object.entries(value)) {
      try {
        result[k] = serialize(v);
      } catch (e) {
        result[k] = { __type: 'Circular', message: '[Circular reference]' };
      }
    }
    return result;
  }
  
  // Function (can't serialize)
  if (typeof value === 'function') {
    return { __type: 'Function', name: value.name || 'anonymous' };
  }
  
  // Other (Symbol, etc.)
  return { __type: 'Unsupported', toString: String(value) };
}

/**
 * Deserialize values from JSON transport
 */
export function deserialize(value) {
  if (value === null || value === undefined) return value;
  
  if (typeof value !== 'object') return value;
  
  // Check for special types
  if (value.__type) {
    switch (value.__type) {
      case 'Date':
        return new Date(value.value);
      case 'Buffer':
        return Buffer.from(value.value, value.encoding || 'base64');
      case 'Function':
        // Functions can't be reconstructed — return noop
        return () => {};
      case 'Circular':
      case 'Unsupported':
        return value;
    }
  }
  
  // Recurse into array
  if (Array.isArray(value)) {
    return value.map(deserialize);
  }
  
  // Recurse into object
  const result = {};
  for (const [k, v] of Object.entries(value)) {
    result[k] = deserialize(v);
  }
  return result;
}

/**
 * Standard error response format
 */
export function formatError(err) {
  return {
    success: false,
    error: {
      message: err.message,
      name: err.name,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
      code: err.code
    }
  };
}

/**
 * Success response wrapper
 */
export function formatSuccess(result) {
  return {
    success: true,
    result: serialize(result)
  };
}

/**
 * Extract public methods and properties from a library object
 */
export function getLibraryAPI(lib, options = {}) {
  const { includeProperties = false, exclude = [] } = options;
  const api = {};
  
  const allKeys = Reflect.ownKeys(lib);
  
  for (const key of allKeys) {
    const keyStr = String(key);
    
    // Skip private/protected
    if (keyStr.startsWith('_') || keyStr.startsWith('#') || exclude.includes(keyStr)) {
      continue;
    }
    
    const descriptor = Object.getOwnPropertyDescriptor(lib, key);
    const value = lib[key];
    
    // Decide if this is callable
    const isMethod = typeof value === 'function';
    const isProperty = typeof value !== 'function' && includeProperties;
    
    if (isMethod) {
      api[key] = {
        type: 'method',
        signature: {
          name: key,
          length: value.length,
          // Note: we can't get full type info without param types, this is just arity
        }
      };
    } else if (isProperty) {
      api[key] = {
        type: 'property',
        value: serialize(value)
      };
    }
  }
  
  return api;
}
