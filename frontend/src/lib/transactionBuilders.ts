// Re-export new contract wrappers for backward compatibility
// This file is deprecated and should be replaced by direct imports from contracts/

export { Factory } from './contracts/Factory';
export { LiquidityPool } from './contracts/LiquidityPool';
export { StableSwapPool } from './contracts/StableSwapPool';
export { LPPositionNFT } from './contracts/LPPositionNFT';
export { FeeDistributor } from './contracts/FeeDistributor';

// Legacy exports to maintain compatibility during refactor
import { Factory } from './contracts/Factory';
import { LiquidityPool } from './contracts/LiquidityPool';
import { StableSwapPool } from './contracts/StableSwapPool';
import { LPPositionNFT } from './contracts/LPPositionNFT';
import { FeeDistributor } from './contracts/FeeDistributor';

export const buildCreatePoolTx = Factory.createPool;
export const buildSwapXForYTx = LiquidityPool.swapXForY;
export const buildSwapYForXTx = LiquidityPool.swapYForX;
export const buildAddLiquidityWithNFTTx = LiquidityPool.addLiquidityWithNFT;
export const buildAddLiquidityToPositionTx = LiquidityPool.addLiquidityToPosition;
export const buildRemoveLiquidityTx = LiquidityPool.removeLiquidity;
export const buildStableSwapXForYTx = StableSwapPool.swapXForY;
export const buildAddLiquidityStableWithNFTTx = StableSwapPool.addLiquidityWithNFT;
export const buildTransferNFTTx = LPPositionNFT.transferPosition;
export const buildBurnNFTTx = LPPositionNFT.burn;
export const buildClaimFeesTx = FeeDistributor.claimFees;
export const buildAutoCompoundTx = FeeDistributor.autoCompound;
export const buildClaimProtocolFeesTx = Factory.claimProtocolFees;
