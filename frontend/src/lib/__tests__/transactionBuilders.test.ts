import { describe, it, expect } from 'vitest';
import { buildSwapXForYTx, buildAddLiquidityWithNFTTx, buildClaimFeesTx, buildTransferNFTTx } from '../transactionBuilders';

// Use valid-length Sui-like IDs (0x + 64 hex chars) for dummy objects
const DUMMY_POOL = '0x' + 'a'.repeat(64);
const DUMMY_POSITION = '0x' + 'b'.repeat(64);
const DUMMY_RECIPIENT = '0x' + 'c'.repeat(64);

describe('Transaction builders', () => {
  it('buildSwapXForYTx builds transaction without throwing', () => {
    const tx = buildSwapXForYTx({
      poolId: DUMMY_POOL,
      amountIn: '1000',
      minOut: '900',
      maxPriceNumer: '10000',
      maxPriceDenom: '10000',
      deadlineMs: '123456789'
    });
    expect(tx).toBeTruthy();
  });

  it('buildAddLiquidityWithNFTTx builds transaction', () => {
    const tx = buildAddLiquidityWithNFTTx({ poolId: DUMMY_POOL, amountX: '100', amountY: '200', metadata: '{"note":"test"}' });
    expect(tx).toBeTruthy();
  });

  it('buildClaimFeesTx builds claim call', () => {
    const tx = buildClaimFeesTx({ poolId: DUMMY_POOL, positionId: DUMMY_POSITION });
    expect(tx).toBeTruthy();
  });

  it('buildTransferNFTTx builds transfer call', () => {
    const tx = buildTransferNFTTx({ positionId: DUMMY_POSITION, recipient: DUMMY_RECIPIENT });
    expect(tx).toBeTruthy();
  });
});
