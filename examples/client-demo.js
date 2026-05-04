/**
 * Client Demo — Using the remote proxy for country-list-js
 * 
 * Set endpoint: export REMOTE_LIB_ENDPOINT=https://your-app.vercel.app
 * Or configure inline: createRemoteLibProxy('https://...', { timeoutMs: 5000 })
 */

import { createRemoteLibProxy, createLocalProxy } from '../src/index.js';

const ENDPOINT = process.env.REMOTE_LIB_ENDPOINT || 'http://localhost:3000';

async function main() {
  console.log('=== Remote Library Proxy Demo ===\n');
  
  // Connect to remote API
  console.log(`Connecting to: ${ENDPOINT}`);
  const countries = createRemoteLibProxy(ENDPOINT, {
    timeoutMs: 10000,
    onError: (err) => console.error('Remote error:', err.message)
  });
  
  // Optional: wait for metadata
  await countries.connect();
  console.log(`✓ Connected to: ${countries.info.library} v${countries.info.version}`);
  console.log(`✓ Methods: (${countries.methods.length}) ${countries.methods.slice(0, 8).join(', ')}...\n`);
  
  // Demo calls
  console.log('--- Country lookups ---');
  
  // Find by ISO2
  const usa = await countries.findByIso2('US');
  console.log('findByIso2("US"):');
  console.log(`  ${usa.name} (${usa.code.iso2}/${usa.code.iso3})`);
  console.log(`  Capital: ${usa.capital}, Currency: ${usa.currency.code} (${usa.currency.symbol})`);
  console.log(`  Continent: ${usa.continent}, Region: ${usa.region}`);
  
  // Find by phone number prefix
  console.log('\n--- findByPhoneNbr("+1") → US/Canada/Caribbean ---');
  const byPhone = await countries.findByPhoneNbr('+1');
  console.log(`  Found ${byPhone.length} countries with +1 prefix`);
  console.log(`  First 3: ${byPhone.map(c => c.name).join(', ')}`);
  
  // Get all continents
  console.log('\n--- continents() ---');
  const continents = await countries.continents();
  console.log(`  Continents: ${continents.join(', ')}`);
  
  // List all countries (returns array)
  console.log('\n--- names() ---');
  const allNames = await countries.names();
  console.log(`  Total countries: ${allNames.length}`);
  console.log(`  Sample: ${allNames.slice(0, 10).join(', ')}`);
  
  // Find by currency
  console.log('\n--- findByCurrency("EUR") ---');
  const euroCountries = await countries.findByCurrency('EUR');
  console.log(`  EUR countries: ${euroCountries.map(c => c.name).join(', ')}`);
  
  // Province lookup (for countries with provinces/states)
  console.log('\n--- findByProvince("California") ---');
  const cali = await countries.findByProvince('California');
  console.log(`  Found ${cali.length} country(ies): ${cali.map(c => c.name).join(', ')}`);
  
  // Get single country all data
  console.log('\n--- Full object for Japan ---');
  const japan = await countries.findByName('Japan');
  console.log(JSON.stringify(japan, null, 2).slice(0, 500) + '...');
  
  console.log('\n✅ Demo complete!');
}

// Also show local proxy option
async function localDemo() {
  console.log('\n\n=== Local Proxy (no network) ===\n');
  
  try {
    // This requires country-list-js to be installed
    const localCountries = await createLocalProxy('country-list-js');
    await localCountries.connect();
    console.log(`✓ Loaded locally: ${localCountries.info.library}`);
    console.log(`Japan: ${(await localCountries.findByName('Japan')).name}`);
  } catch (err) {
    console.log('Local demo skipped (install country-list-js to try):', err.message);
  }
}

// Run
main().catch(console.error);
localDemo().catch(() => {});
