/**
 * Environment Configuration Validation
 * Ensures all required environment variables are present
 */

interface EnvConfig {
  // Network
  networkUrl: string;
  network: 'mainnet' | 'testnet' | 'devnet' | 'localnet';
  
  // Package & Objects
  packageId: string;
  factoryId: string;
  feeStoreId: string;
  nftStoreId: string;
  clockId: string;
  
  // Optional
  demoPool1?: string;
  demoPool2?: string;
  
  // Feature flags
  enableAnalytics: boolean;
  enableErrorReporting: boolean;
}

/**
 * Validate required environment variable
 */
function requireEnv(key: string): string {
  const value = import.meta.env[key];
  if (!value || value.trim() === '') {
    throw new Error(
      `Missing required environment variable: ${key}\n` +
      `Please check your .env file and ensure all required variables are set.\n` +
      `See .env.example for reference.`
    );
  }
  return value;
}

/**
 * Get optional environment variable
 */
function getEnv(key: string, defaultValue: string = ''): string {
  return import.meta.env[key] || defaultValue;
}

/**
 * Validate Sui address format
 */
function validateAddress(address: string, name: string): string {
  if (!address.startsWith('0x')) {
    throw new Error(`Invalid ${name}: Must start with 0x`);
  }
  
  const normalized = address.slice(2);
  if (!/^[0-9a-fA-F]{1,64}$/.test(normalized)) {
    throw new Error(`Invalid ${name}: Must be a valid hex address`);
  }
  
  return address;
}

/**
 * Load and validate environment configuration
 */
export function loadEnvConfig(): EnvConfig {
  try {
    // Required variables
    // Support both VITE_SUI_NETWORK_URL and legacy VITE_SUI_RPC_URL
    const networkUrl = import.meta.env.VITE_SUI_NETWORK_URL || import.meta.env.VITE_SUI_RPC_URL;
    if (!networkUrl || networkUrl.trim() === '') {
      throw new Error(
        'Missing required environment variable: VITE_SUI_NETWORK_URL (or VITE_SUI_RPC_URL)\n' +
        'Please check your .env file and ensure all required variables are set.\n' +
        'See .env.example for reference.'
      );
    }
    const packageId = validateAddress(requireEnv('VITE_PACKAGE_ID'), 'VITE_PACKAGE_ID');
    const factoryId = validateAddress(requireEnv('VITE_FACTORY_ID'), 'VITE_FACTORY_ID');
    const feeStoreId = validateAddress(requireEnv('VITE_FEE_STORE_ID'), 'VITE_FEE_STORE_ID');
    const nftStoreId = validateAddress(requireEnv('VITE_NFT_STORE_ID'), 'VITE_NFT_STORE_ID');
    
    // Clock ID (usually 0x6 on all networks)
    const clockId = getEnv('VITE_CLOCK_ID', '0x6');
    
    // Optional demo pools
    const demoPool1 = getEnv('VITE_DEMO_POOL_1');
    const demoPool2 = getEnv('VITE_DEMO_POOL_2');
    
    // Determine network from URL
    let network: EnvConfig['network'] = 'testnet';
    const lowerUrl = networkUrl.toLowerCase();
    if (lowerUrl.includes('mainnet')) network = 'mainnet';
    else if (lowerUrl.includes('devnet')) network = 'devnet';
    else if (lowerUrl.includes('local')) network = 'localnet';
    
    // Feature flags
    const enableAnalytics = getEnv('VITE_ENABLE_ANALYTICS', 'false') === 'true';
    const enableErrorReporting = getEnv('VITE_ENABLE_ERROR_REPORTING', 'false') === 'true';
    
    const config: EnvConfig = {
      networkUrl,
      network,
      packageId,
      factoryId,
      feeStoreId,
      nftStoreId,
      clockId,
      demoPool1: demoPool1 || undefined,
      demoPool2: demoPool2 || undefined,
      enableAnalytics,
      enableErrorReporting,
    };
    
    // Log configuration (without sensitive data)
    console.log('[Config] Environment loaded:', {
      network: config.network,
      packageId: config.packageId.slice(0, 10) + '...',
      hasPool1: !!config.demoPool1,
      hasPool2: !!config.demoPool2,
    });
    
    return config;
  } catch (error) {
    console.error('[Config] Failed to load environment:', error);
    throw error;
  }
}

/**
 * Export singleton config instance
 */
export const envConfig = loadEnvConfig();

/**
 * Helper to check if running in production
 */
export const isProduction = import.meta.env.PROD;

/**
 * Helper to check if running in development
 */
export const isDevelopment = import.meta.env.DEV;
