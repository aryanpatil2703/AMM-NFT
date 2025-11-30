# Frontend & Protocol Manual Testing Guide

This guide covers end-to-end manual verification steps for each PRD workflow using the deployed testnet contracts.

## Prerequisites
- .env configured with: `VITE_SUI_RPC_URL`, `VITE_PACKAGE_ID`, `VITE_FACTORY_ID`, `VITE_FEE_STORE_ID`, `VITE_NFT_STORE_ID`, `VITE_CLOCK_ID`, `VITE_DEMO_POOL_1` (and any additional pool IDs).
- Wallet extension installed (Sui Wallet / Ethos) with testnet SUI and demo tokens.
- At least one demo pool created; if not, follow Create Pool steps first.

## 1. Swap Execution
1. Open `/swap`.
2. Select token pair matching an existing pool (ensure `VITE_DEMO_POOL_1`).
3. Enter an input amount; verify live quote, price impact, minimum received.
4. Change slippage buttons; confirm minimum received value updates.
5. Set a custom slippage; refresh page; verify persistence from localStorage.
6. Click `Swap`; approve wallet.
7. Confirm transaction digest alert.
8. Scroll to Recent Swaps; event appears with timestamp and amounts.

## 2. Pool Creation
1. Navigate to `/create-pool`.
2. Enter token X/Y addresses and choose fee tier.
3. Provide initial liquidity amounts (non-zero).
4. Submit and approve.
5. Record transaction digest; add resulting pool object ID to `.env` if used as demo.
6. Verify new pool shows in `/pools` list.

## 3. Add Liquidity (New Position)
1. Go to `/pools/:poolId` and select `Add Liquidity` tab.
2. Enter deposit amounts; verify required ratio Y and LP estimate.
3. Submit; approve.
4. Note success digest; position NFT ID should appear in explorer under owned objects.
5. Check `/positions` — new position card appears.

## 4. Add Liquidity (Existing Position)
1. Copy existing position NFT ID.
2. Use (future enhancement) form for adding to existing position, or adapt direct call if implemented.
3. Verify updated LP amount on Position Detail page after indexing delay.

## 5. Claim & Auto-Compound Fees
1. On `/positions/:positionId`, ensure some swap activity occurred to accrue fees.
2. Click `Claim Fees`; approve; alert shows digest.
3. Refresh page; feesX/feesY adjust (may reset to 0 or reflect updated accrual logic).
4. Perform additional swaps; click `Auto-Compound`; LP amount should increase (post-index delay).

## 6. Remove Liquidity
1. Navigate to pool, `Remove Liquidity` tab.
2. Enter position NFT ID, LP amount subset (partial) and min amounts.
3. Submit; approve; verify reduced LP on position.
4. Repeat with remaining LP to zero; position NFT becomes empty (lpAmount == 0).
5. Burn NFT via `Burn NFT` (enabled only when lpAmount == 0); approve; confirm NFT removed.

## 7. Transfer LP Position NFT
1. On Position Detail page, enter recipient address in transfer input.
2. Click `Transfer NFT`; approve.
3. Verify position disappears from your `/positions` after refresh and appears under recipient's wallet.

## 8. StableSwap Flow (If Stable Pools Deployed)
1. Use stable pool ID in `/pools/:stablePoolId`.
2. Compare price impact vs constant product pool for small trades.
3. Execute swaps; verify events labeled `StableSwapExecuted`.

## 9. Protocol Fees (Admin)
1. Open `/admin` (future enrichment may add protocol fee views).
2. Execute claim protocol fees if builder wired; verify FeeStore object changes.

## 10. Event & History Validation
- Cross-check recent swap events against blockchain explorer using transaction digests from UI.
- Ensure timestamps align and amounts match parsed JSON fields.

## 11. Resilience & Edge Cases
- Attempt extremely small input amounts (precision handling).
- Large trades relative to reserves and verify price impact spikes.
- Slippage set very low (0.1%); confirm swap fails on insufficient minOut if market moves.

## 12. Cleanup
- Remove test pools if necessary by contract admin tools.
- Reset `.env` for production deployment (keep only required demo IDs).

## Troubleshooting
| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| Swap button disabled | No wallet connected or amount empty | Connect wallet / enter amount |
| Transaction build error | Missing .env IDs or incorrect pool ID | Verify `.env` values and rebuild | 
| Events not appearing | Using wrong pool or network delay | Confirm pool ID & wait for indexing |
| Position not updating | RPC caching / indexing latency | Refresh after 10–30s |

## Pending Enhancements
- Percent slider for removal with auto min-out.
- Dynamic metadata view integration.
- User filter and price impact per event.
- Toast notifications & confirmations modals.

---
Test suite (Vitest) covers math, builders, and slippage persistence; manual tests cover on-chain flows.
