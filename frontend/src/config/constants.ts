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
    logoUrl: '/tokens/sui.svg',
  },
  {
    address: '0xa1ec7fc00a6f40db9693ad1415d0c193ad3906494428cf252621037bd7117e29::usdc::USDC', // Mock USDC
    symbol: 'USDC',
    name: 'USD Coin (Mock)',
    decimals: 6,
    logoUrl: 'https://assets.coingecko.com/coins/images/6319/small/USD_Coin_icon.png',
  },
  {
    address: '0xaf8cd5edc19c4512f4259f0bee101a40d41ebed738ade5874359610ef8eeced5::coin::COIN', // Mock ETH
    symbol: 'ETH',
    name: 'Ethereum (Mock)',
    decimals: 8,
    logoUrl: 'https://assets.coingecko.com/coins/images/279/small/ethereum.png',
  },
  {
    address: '0x027792d9fed7f9844eb4839566001bb6f6cb4804f66aa2da6fe1ee242d896881::coin::COIN', // Mock BTC
    symbol: 'BTC',
    name: 'Bitcoin (Mock)',
    decimals: 8,
    logoUrl: 'https://assets.coingecko.com/coins/images/1/small/bitcoin.png',
  },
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
