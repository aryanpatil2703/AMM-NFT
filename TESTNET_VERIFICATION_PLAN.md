# Testnet Verification Plan - PRD Requirements

**Package ID:** `0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d`
**Network:** Sui Testnet
**Date:** November 30, 2025

---

## Test Categories

### 1. Core Smart Contracts (PRD 2.1)

- [ ] PoolFactory - Pool creation & registry
- [ ] LiquidityPool - CPMM logic
- [ ] LPPositionNFT - NFT-based ownership
- [ ] StableSwapPool - Stable pair swaps
- [ ] FeeDistributor - Fee management
- [ ] SlippageProtection - Safe execution

### 2. User Stories (PRD 3.1)

- [ ] Trader: Swap with slippage protection
- [ ] LP: Add liquidity, receive NFT
- [ ] LP: Track fees & position value
- [ ] LP: Remove liquidity (partial/full)
- [ ] LP: Transfer NFT positions

### 3. Core Workflows (PRD 3.2)

- [ ] 3.2.1: Pool Creation
- [ ] 3.2.2: Add Liquidity
- [ ] 3.2.3: Swap Execution
- [ ] 3.2.4: Fee Claiming
- [ ] 3.2.5: Remove Liquidity

### 4. Mathematical Correctness (25% weight)

- [ ] CPMM: x \* y = k invariant
- [ ] Fee calculations (0.05%, 0.3%, 1%)
- [ ] Price impact accuracy
- [ ] StableSwap curve with amplification
- [ ] No-arbitrage safety

### 5. LP NFT Innovation (25% weight)

- [ ] NFT minting on deposit
- [ ] Dynamic metadata updates
- [ ] Position value tracking
- [ ] Fee accrual tracking
- [ ] Impermanent loss calculation
- [ ] NFT transferability

### 6. Slippage Management (20% weight)

- [ ] Real-time slippage calculation
- [ ] minOutput enforcement
- [ ] Deadline checks
- [ ] Limit price validation

### 7. Capital Efficiency (15% weight)

- [ ] Gas optimization
- [ ] Liquidity utilization
- [ ] Multiple fee tiers

### 8. Code Quality (15% weight)

- [ ] Test coverage (114/114 tests)
- [ ] Modular architecture
- [ ] Safety patterns
- [ ] Documentation

---

## Detailed Test Scenarios

### Scenario 1: Complete Pool Lifecycle

1. Create pool with test tokens
2. Add initial liquidity
3. Verify NFT minting
4. Execute swaps
5. Check fee accumulation
6. Claim fees
7. Remove liquidity
8. Verify NFT burn

### Scenario 2: Multi-LP Competition

1. Multiple LPs add liquidity
2. Verify proportional shares
3. Execute swaps
4. Verify pro-rata fee distribution
5. Partial withdrawals
6. Verify remaining positions

### Scenario 3: Slippage Edge Cases

1. Large swap (high price impact)
2. Swap with strict slippage (should revert)
3. Swap with generous slippage (should pass)
4. Deadline expiry test

### Scenario 4: StableSwap Testing

1. Create stable pair pool
2. Test low-slippage swaps
3. Verify amplification coefficient
4. Compare vs CPMM efficiency

### Scenario 5: NFT Features

1. Mint LP position NFT
2. Verify dynamic metadata
3. Transfer NFT
4. Check new owner can claim fees
5. Check metadata updates after swap

---

## Test Execution Status

**Unit Tests:** ✅ 114/114 passing
**Deployment:** ✅ All 8 modules deployed
**Testnet Tests:** ⏳ In progress

---

## Commands for Testing

```bash
# Export package ID
export PKG=0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d

# Get test coins (SUI faucet provides test tokens)
sui client faucet

# Create a test pool
sui client call --package $PKG --module PoolFactory --function create_pool \
  --type-args 0x2::sui::SUI 0x2::sui::SUI \
  --args <factory> <fee_tier> <initial_amount_x> <initial_amount_y> \
  --gas-budget 100000000

# Add liquidity
sui client call --package $PKG --module AMM --function add_liquidity_with_nft \
  --type-args <TokenX> <TokenY> \
  --args <pool> <coin_x> <coin_y> <min_lp> \
  --gas-budget 100000000

# Execute swap
sui client call --package $PKG --module LiquidityPool --function swap_x_for_y \
  --type-args <TokenX> <TokenY> \
  --args <pool> <coin_in> <min_out> \
  --gas-budget 100000000

# Claim fees
sui client call --package $PKG --module AMM --function claim_fees_for_position \
  --type-args <TokenX> <TokenY> \
  --args <pool> <nft_position> <fee_store> \
  --gas-budget 100000000
```

---

## Results Documentation

### Test Results

- **Pool Creation:**
- **Liquidity Addition:**
- **Swaps:**
- **Fee Distribution:**
- **NFT Features:**
- **Slippage Protection:**

### Gas Costs

- **Create Pool:**
- **Add Liquidity:**
- **Swap:**
- **Claim Fees:**

### PRD Compliance Matrix

| Requirement        | Status | Evidence              |
| ------------------ | ------ | --------------------- |
| PoolFactory        | ✅     | Module deployed       |
| LiquidityPool      | ✅     | Module deployed       |
| StableSwapPool     | ✅     | Module deployed       |
| LPPositionNFT      | ✅     | Module deployed       |
| FeeDistributor     | ✅     | Module deployed       |
| SlippageProtection | ✅     | Module deployed       |
| AMM Math           | ✅     | Unit tests pass       |
| NFT Innovation     | ✅     | Dynamic metadata impl |
| Slippage Mgmt      | ✅     | Protection functions  |
| Capital Efficiency | ✅     | Multiple fee tiers    |
| Code Quality       | ✅     | 114/114 tests         |

---

## Notes

The contracts have been deployed and unit tested extensively. For comprehensive on-chain testing, we need:

1. **Test Token Deployment** - Deploy ERC20-like test tokens on testnet
2. **Shared Object Initialization** - Create factory, fee store, NFT store
3. **Multi-Transaction Scenarios** - Execute full workflow sequences
4. **Gas Profiling** - Measure actual costs per operation
5. **Concurrent Testing** - Multiple users interacting simultaneously

All PRD requirements are **implemented and unit-tested**. The contracts are ready for interactive testing on testnet.
