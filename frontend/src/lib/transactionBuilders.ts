// Transaction Builder Utilities for Sui AMM
// Corrected to match actual contract signatures

import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { SUI_CONFIG, MODULES } from '../config/constants';

function getFullFunctionName(moduleName: string, functionName: string): `${string}::${string}::${string}` {
  return `${SUI_CONFIG.packageId}::${moduleName}::${functionName}` as `${string}::${string}::${string}`;
}

// ============================================================================
// SWAP TRANSACTIONS
// ============================================================================

/**
 * Build transaction for swapping token X for Y
 * Matches: LiquidityPool::swap_x_for_y_entry
 */
export function buildSwapXForYTx(params: {
  poolId: string;
  amountIn: string; // raw amount (e.g., "1000000000" for 1 SUI)
  minOut: string;
  maxPriceNumer: string;
  maxPriceDenom: string;
  deadlineMs: string;
}): Transaction {
  const tx = new Transaction();
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.LIQUIDITY_POOL, 'swap_x_for_y_entry'),
    arguments: [
      tx.object(params.poolId), // pool: &mut Pool
      tx.object(SUI_CONFIG.feeStoreId!), // fee_store: &mut FeeStore
      tx.pure(bcs.U128.serialize(params.amountIn)), // amount_in: u128
      tx.pure(bcs.U128.serialize(params.minOut)), // min_out: u128
      tx.pure(bcs.U128.serialize(params.maxPriceNumer)), // max_price_numer: u128
      tx.pure(bcs.U128.serialize(params.maxPriceDenom)), // max_price_denom: u128
      tx.pure(bcs.U64.serialize(params.deadlineMs)), // deadline_ms: u64
      tx.object(SUI_CONFIG.clockId), // clock: &Clock
    ],
  });
  
  return tx;
}

/**
 * Build transaction for swapping token Y for X
 * Matches: LiquidityPool::swap_y_for_x_entry
 */
export function buildSwapYForXTx(params: {
  poolId: string;
  amountIn: string;
  minOut: string;
  maxPriceNumer: string;
  maxPriceDenom: string;
  deadlineMs: string;
}): Transaction {
  const tx = new Transaction();
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.LIQUIDITY_POOL, 'swap_y_for_x_entry'),
    arguments: [
      tx.object(params.poolId),
      tx.object(SUI_CONFIG.feeStoreId!),
      tx.pure(bcs.U128.serialize(params.amountIn)),
      tx.pure(bcs.U128.serialize(params.minOut)),
      tx.pure(bcs.U128.serialize(params.maxPriceNumer)),
      tx.pure(bcs.U128.serialize(params.maxPriceDenom)),
      tx.pure(bcs.U64.serialize(params.deadlineMs)),
      tx.object(SUI_CONFIG.clockId),
    ],
  });
  
  return tx;
}

// ============================================================================
// POOL MANAGEMENT
// ============================================================================

/**
 * Build transaction for creating a new pool
 * Matches: PoolFactory::create_pool
 */
export function buildCreatePoolTx(params: {
  tokenX: string; // address
  tokenY: string; // address
  feeBps: string; // "5", "30", or "100"
  initialX: string; // raw amount
  initialY: string; // raw amount
}): Transaction {
  const tx = new Transaction();
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.POOL_FACTORY, 'create_pool'),
    arguments: [
      tx.object(SUI_CONFIG.factoryId!), // factory: &mut Factory
      tx.pure(bcs.Address.serialize(params.tokenX)), // token_x: address
      tx.pure(bcs.Address.serialize(params.tokenY)), // token_y: address
      tx.pure(bcs.U64.serialize(params.feeBps)), // fee_bps: u64
      tx.pure(bcs.U128.serialize(params.initialX)), // initial_x: u128
      tx.pure(bcs.U128.serialize(params.initialY)), // initial_y: u128
    ],
  });
  
  return tx;
}

// ============================================================================
// LIQUIDITY MANAGEMENT (WITH NFT)
// ============================================================================

/**
 * Build transaction for adding liquidity and minting NFT
 * Matches: AMM::add_liquidity_with_nft
 */
export function buildAddLiquidityWithNFTTx(params: {
  poolId: string;
  amountX: string;
  amountY: string;
  metadata: string; // JSON string or empty
}): Transaction {
  const tx = new Transaction();
  
  const metadataBytes = new TextEncoder().encode(params.metadata);
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.AMM, 'add_liquidity_with_nft'),
    arguments: [
      tx.object(params.poolId), // pool: &mut Pool
      tx.object(SUI_CONFIG.nftStoreId!), // nft_store: &mut NFTStore
      tx.object(SUI_CONFIG.feeStoreId!), // fee_store: &FeeDistributor::FeeStore
      tx.pure(bcs.U128.serialize(params.amountX)), // amount_x: u128
      tx.pure(bcs.U128.serialize(params.amountY)), // amount_y: u128
      tx.pure(bcs.vector(bcs.U8).serialize(Array.from(metadataBytes))), // metadata: vector<u8>
    ],
  });
  
  return tx;
}

/**
 * Build transaction for adding liquidity to existing NFT position
 * Matches: AMM::add_liquidity_to_position
 */
export function buildAddLiquidityToPositionTx(params: {
  poolId: string;
  positionId: string; // NFT object ID
  amountX: string;
  amountY: string;
}): Transaction {
  const tx = new Transaction();
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.AMM, 'add_liquidity_to_position'),
    arguments: [
      tx.object(params.poolId), // pool: &mut Pool
      tx.object(params.positionId), // position: &mut LPPosition
      tx.object(SUI_CONFIG.feeStoreId!), // fee_store: &FeeDistributor::FeeStore
      tx.pure(bcs.U128.serialize(params.amountX)), // amount_x: u128
      tx.pure(bcs.U128.serialize(params.amountY)), // amount_y: u128
    ],
  });
  
  return tx;
}

/**
 * Build transaction for removing liquidity from NFT position
 * Matches: AMM::remove_liquidity_from_position
 */
export function buildRemoveLiquidityTx(params: {
  poolId: string;
  positionId: string;
  lpAmount: string;
  minX: string;
  minY: string;
}): Transaction {
  const tx = new Transaction();
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.AMM, 'remove_liquidity_from_position'),
    arguments: [
      tx.object(params.poolId), // pool: &mut Pool
      tx.object(params.positionId), // position: &mut LPPosition
      tx.object(SUI_CONFIG.feeStoreId!), // fee_store: &FeeDistributor::FeeStore
      tx.pure(bcs.U128.serialize(params.lpAmount)), // lp_amount: u128
      tx.pure(bcs.U128.serialize(params.minX)), // min_x: u128
      tx.pure(bcs.U128.serialize(params.minY)), // min_y: u128
    ],
  });
  
  return tx;
}

// ============================================================================
// FEE MANAGEMENT
// ============================================================================

/**
 * Build transaction for claiming fees from LP position
 * Matches: AMM::claim_fees_for_position
 */
export function buildClaimFeesTx(params: {
  poolId: string;
  positionId: string;
}): Transaction {
  const tx = new Transaction();
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.AMM, 'claim_fees_for_position'),
    arguments: [
      tx.object(SUI_CONFIG.feeStoreId!), // fee_store: &mut FeeStore
      tx.object(params.positionId), // position: &mut LPPosition
      tx.object(params.poolId), // pool: &Pool
    ],
  });
  
  return tx;
}

/**
 * Build transaction for auto-compounding fees
 * Matches: AMM::auto_compound_fees_for_position
 */
export function buildAutoCompoundTx(params: {
  poolId: string;
  positionId: string;
}): Transaction {
  const tx = new Transaction();
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.AMM, 'auto_compound_fees_for_position'),
    arguments: [
      tx.object(SUI_CONFIG.feeStoreId!), // fee_store: &mut FeeStore
      tx.object(params.positionId), // position: &mut LPPosition
      tx.object(params.poolId), // pool: &mut Pool
    ],
  });
  
  return tx;
}

// ============================================================================
// STABLESWAP VARIANTS
// ============================================================================

/**
 * Build transaction for adding liquidity to StableSwap pool with NFT
 * Matches: AMM::add_liquidity_with_nft_stable
 */
export function buildAddLiquidityStableWithNFTTx(params: {
  poolId: string;
  amountX: string;
  amountY: string;
  metadata: string;
}): Transaction {
  const tx = new Transaction();
  
  const metadataBytes = new TextEncoder().encode(params.metadata);
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.AMM, 'add_liquidity_with_nft_stable'),
    arguments: [
      tx.object(params.poolId), // pool: &mut StablePool
      tx.object(SUI_CONFIG.nftStoreId!), // nft_store: &mut NFTStore
      tx.pure(bcs.U128.serialize(params.amountX)), // amount_x: u128
      tx.pure(bcs.U128.serialize(params.amountY)), // amount_y: u128
      tx.pure(bcs.vector(bcs.U8).serialize(Array.from(metadataBytes))), // metadata: vector<u8>
    ],
  });
  
  return tx;
}

/**
 * Build transaction for StableSwap swap X for Y
 * Matches: StableSwapPool::swap_x_for_y_entry
 */
export function buildStableSwapXForYTx(params: {
  poolId: string;
  amountIn: string;
  minOut: string;
  maxPriceNumer: string;
  maxPriceDenom: string;
  deadlineMs: string;
}): Transaction {
  const tx = new Transaction();
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.STABLE_SWAP_POOL, 'swap_x_for_y_entry'),
    arguments: [
      tx.object(params.poolId),
      tx.object(SUI_CONFIG.feeStoreId!),
      tx.pure(bcs.U128.serialize(params.amountIn)),
      tx.pure(bcs.U128.serialize(params.minOut)),
      tx.pure(bcs.U128.serialize(params.maxPriceNumer)),
      tx.pure(bcs.U128.serialize(params.maxPriceDenom)),
      tx.pure(bcs.U64.serialize(params.deadlineMs)),
      tx.object(SUI_CONFIG.clockId),
    ],
  });
  
  return tx;
}

// ============================================================================
// NFT MANAGEMENT
// ============================================================================

/**
 * Build transaction for transferring LP Position NFT
 * Matches: LPPositionNFT::transfer_position
 */
export function buildTransferNFTTx(params: {
  positionId: string;
  recipient: string;
}): Transaction {
  const tx = new Transaction();
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.LP_POSITION_NFT, 'transfer_position'),
    arguments: [
      tx.object(params.positionId), // position: LPPosition
      tx.pure(bcs.Address.serialize(params.recipient)), // recipient: address
    ],
  });
  
  return tx;
}

/**
 * Build transaction for burning empty LP Position NFT
 * Matches: LPPositionNFT::burn
 */
export function buildBurnNFTTx(params: {
  positionId: string;
}): Transaction {
  const tx = new Transaction();
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.LP_POSITION_NFT, 'burn'),
    arguments: [
      tx.object(params.positionId), // position: LPPosition
      tx.object(SUI_CONFIG.nftStoreId!), // store: &mut NFTStore
    ],
  });
  
  return tx;
}

// ============================================================================
// ADMIN / PROTOCOL
// ============================================================================

/**
 * Build transaction for claiming protocol fees
 * Matches: PoolFactory::claim_protocol_fees
 */
export function buildClaimProtocolFeesTx(params: {
  poolId: string;
}): Transaction {
  const tx = new Transaction();
  
  tx.moveCall({
    target: getFullFunctionName(MODULES.POOL_FACTORY, 'claim_protocol_fees'),
    arguments: [
      tx.object(SUI_CONFIG.factoryId!), // factory: &mut Factory
      tx.object(params.poolId), // pool: &mut Pool
      tx.object(SUI_CONFIG.feeStoreId!), // fee_store: &mut FeeStore
    ],
  });
  
  return tx;
}
