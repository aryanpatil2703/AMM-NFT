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
 * Load and validate environment configuration
 */
export function loadEnvConfig(): EnvConfig {
  try {
    // Check if we are in a Vite environment
    const isVite = typeof import.meta !== 'undefined' && import.meta.env !== undefined;

    // Helper to get env var
    const getEnvVar = (key: string): string | undefined => {
      if (isVite) {
        return import.meta.env[key];
      }
      // Fallback for Node.js environment (e.g. scripts)
      if (typeof process !== 'undefined' && process.env) {
        return process.env[key];
      }
      return undefined;
    };

    // Helper to validate required env var
    const requireEnv = (key: string): string => {
      const value = getEnvVar(key);
      if (!value || value.trim() === '') {
        throw new Error(
          `Missing required environment variable: ${key}\n` +
          `Please check your .env file and ensure all required variables are set.\n` +
          `See .env.example for reference.`
        );
      }
      return value;
    };

    // Helper to validate address
    const validateAddress = (address: string, name: string): string => {
      if (!address.startsWith('0x')) {
        throw new Error(`Invalid ${name}: Must start with 0x`);
      }
      const normalized = address.slice(2);
      if (!/^[0-9a-fA-F]{1,64}$/.test(normalized)) {
        throw new Error(`Invalid ${name}: Must be a valid hex address`);
      }
      return address;
    };

    // Required variables
    const networkUrl = getEnvVar('VITE_SUI_NETWORK_URL') || getEnvVar('VITE_SUI_RPC_URL');
    if (!networkUrl || networkUrl.trim() === '') {
      throw new Error('Missing required environment variable: VITE_SUI_NETWORK_URL');
    }

    const packageId = validateAddress(requireEnv('VITE_AMM_PACKAGE_ID'), 'VITE_AMM_PACKAGE_ID');
    const factoryId = validateAddress(requireEnv('VITE_FACTORY_ID'), 'VITE_FACTORY_ID');
    const feeStoreId = validateAddress(requireEnv('VITE_FEE_STORE_ID'), 'VITE_FEE_STORE_ID');
    const nftStoreId = validateAddress(requireEnv('VITE_NFT_STORE_ID'), 'VITE_NFT_STORE_ID');
    const clockId = getEnvVar('VITE_CLOCK_ID') || '0x6';

    // Optional demo pools
    const demoPool1 = getEnvVar('VITE_DEMO_POOL_1');
    const demoPool2 = getEnvVar('VITE_DEMO_POOL_2');

    // Determine network from URL
    let network: EnvConfig['network'] = 'testnet';
    const lowerUrl = networkUrl.toLowerCase();
    if (lowerUrl.includes('mainnet')) network = 'mainnet';
    else if (lowerUrl.includes('devnet')) network = 'devnet';
    else if (lowerUrl.includes('local')) network = 'localnet';

    // Feature flags
    const enableAnalytics = getEnvVar('VITE_ENABLE_ANALYTICS') === 'true';
    const enableErrorReporting = getEnvVar('VITE_ENABLE_ERROR_REPORTING') === 'true';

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
export const isProduction = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.PROD : process.env.NODE_ENV === 'production';

/**
 * Helper to check if running in development
 */
export const isDevelopment = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.DEV : process.env.NODE_ENV !== 'production';
