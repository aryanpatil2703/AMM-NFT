import { envConfig } from './env';

// Sui SDK Configuration
export const SUI_CONFIG = {
  rpcUrl: envConfig.networkUrl,
  network: envConfig.network,
  packageId: envConfig.packageId,
  factoryId: envConfig.factoryId,
  feeStoreId: envConfig.feeStoreId,
  nftStoreId: envConfig.nftStoreId,
  clockId: envConfig.clockId,
};

// Module names
export const MODULES = {
  AMM: 'AMM',
  POOL_FACTORY: 'PoolFactory',
  LIQUIDITY_POOL: 'LiquidityPool',
  STABLE_SWAP_POOL: 'StableSwapPool',
  LP_POSITION_NFT: 'LPPositionNFT',
  FEE_DISTRIBUTOR: 'FeeDistributor',
  SLIPPAGE_PROTECTION: 'SlippageProtection',
  UTILS: 'utils',
};

// Fee tiers (in basis points)
export const FEE_TIERS = [
  { label: '0.05%', value: 5, bps: 5 },
  { label: '0.3%', value: 30, bps: 30 },
  { label: '1%', value: 100, bps: 100 },
];

// Slippage tolerance options
export const SLIPPAGE_OPTIONS = [
  { label: '0.1%', value: 0.001 },
  { label: '0.5%', value: 0.005 },
  { label: '1%', value: 0.01 },
  { label: '3%', value: 0.03 },
  { label: 'Custom', value: -1 },
];

// Token list - these should be fetched from chain or configured per deployment
// Update these addresses with actual token contract addresses on your target network
export const DEMO_TOKENS = [
  {
    address: '0x2::sui::SUI',
    symbol: 'SUI',
    name: 'Sui',
    decimals: 9,
    logoUrl: '/tokens/sui.svg', // Add token logo
  },
  // Note: Add actual token addresses from your deployed contracts or popular tokens on Sui
  // Example structure for production tokens:
  // {
  //   address: '0xYourActualTokenAddress::module::TokenType',
  //   symbol: 'TOKEN',
  //   name: 'Token Name',
  //   decimals: 9,
  //   logoUrl: '/tokens/token.svg',
  // },
];

// Helper to add custom tokens dynamically
export function addCustomToken(token: {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoUrl?: string;
}) {
  const exists = DEMO_TOKENS.find(t => t.address === token.address);
  if (!exists) {
    DEMO_TOKENS.push({ logoUrl: '', ...token });
  }
}
