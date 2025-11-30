# Frontend-Backend Integration Testing Guide

## ✅ Setup Complete

All shared objects have been successfully initialized:

| Object | ID | Status |
|--------|-----|--------|
| **Package** | `0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d` | ✅ Deployed |
| **Factory** | `0x254d3609c7cec9adec2ccd8f3d1166943e7bf204acaa636f94168b998383140c` | ✅ Owned Object |
| **FeeStore** | `0x6de8aeb412cb3119859f9fe3036b4b67fd5d22c7c16c9fd539b25155f6c90a47` | ✅ Shared |
| **NFTStore** | `0xaac285c5ff7cf270d401324ce4044ebbea3c5ab07dbc1262f42c7b23c82914fe` | ✅ Shared |

**frontend/.env has been updated with all object IDs** ✅

---

## 🚀 Quick Start

```bash
# Start the frontend
cd frontend
npm run dev
```

Visit: **http://localhost:5174**

---

## 📋 Integration Test Checklist

### Phase 1: Basic Wallet & Navigation ✅

- [ ] **1.1 Wallet Connection**
  - Go to http://localhost:5174
  - Click "Connect Wallet" button
  - Select Sui Wallet or Ethos
  - Approve connection
  - Verify address displays in header
  - Check balance shows

- [ ] **1.2 Navigation**
  - Test all navigation links (Home, Swap, Pools, Create Pool, Positions, Admin, Docs)
  - Verify each page loads without errors
  - Check responsive design (resize browser)
  - Test mobile menu

---

### Phase 2: Pool Creation & Management 🏊

#### 2.1 Create First Pool (SUI/SUI Mock)

Since we need two different token types, let's create a test pool:

**Option A: Using CLI (Recommended)**

```bash
# Split some SUI coins to use as different "tokens"
sui client split-coin --coin-id <YOUR_SUI_COIN_ID> --amounts 1000000000 1000000000 --gas-budget 10000000

# Note the two new coin object IDs
# Let's call them COIN_X and COIN_Y

# Create pool
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module PoolFactory \
  --function create_pool \
  --type-args "0x2::sui::SUI" "0x2::sui::SUI" \
  --args \
    0x254d3609c7cec9adec2ccd8f3d1166943e7bf204acaa636f94168b998383140c \
    <COIN_X_ADDRESS> \
    <COIN_Y_ADDRESS> \
    30 \
    1000000000 \
    2000000000 \
  --gas-budget 100000000
```

**Transaction will:**
- Create a new `LiquidityPool<SUI, SUI>` object
- Add initial liquidity (1 SUI + 2 SUI)
- Emit `PoolCreated` event
- Return pool ID

**Save the Pool ID** - you'll need it for testing!

---

**Option B: Using Frontend (After fixing token selector)**

1. Go to `/create-pool`
2. Select Token X: SUI
3. Select Token Y: SUI (for testing)
4. Set Fee Tier: 0.3% (30 bps)
5. Enter Initial X: 1.0 SUI
6. Enter Initial Y: 2.0 SUI
7. Click "Create Pool"
8. Sign transaction
9. Wait for confirmation
10. Copy Pool ID from success message

---

#### 2.2 Verify Pool Creation

**Check on-chain:**
```bash
# View created pool object
sui client object <POOL_ID>

# Should see LiquidityPool with:
# - reserve_x: 1000000000 (1 SUI)
# - reserve_y: 2000000000 (2 SUI)
# - total_lp: ~1414213562 (sqrt(1e9 * 2e9))
# - fee_bps: 30
```

**Check in frontend:**
- Go to `/pools`
- See your pool listed
- Click to view details
- Verify reserves, fee tier, price

---

### Phase 3: Add Liquidity + NFT Minting 💎

#### 3.1 Add Liquidity (First Position)

**Using CLI:**

```bash
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module AMM \
  --function add_liquidity_with_nft_entry \
  --type-args "0x2::sui::SUI" "0x2::sui::SUI" \
  --args \
    <POOL_ID> \
    0x6de8aeb412cb3119859f9fe3036b4b67fd5d22c7c16c9fd539b25155f6c90a47 \
    0xaac285c5ff7cf270d401324ce4044ebbea3c5ab07dbc1262f42c7b23c82914fe \
    <COIN_X_ID> \
    500000000 \
    <COIN_Y_ID> \
    1000000000 \
    450000000 \
    950000000 \
    1800000 \
    0x6 \
  --gas-budget 100000000
```

**Parameters:**
- `<POOL_ID>`: Your pool from step 2.1
- FeeStore: `0x6de8aeb412cb3119859f9fe3036b4b67fd5d22c7c16c9fd539b25155f6c90a47`
- NFTStore: `0xaac285c5ff7cf270d401324ce4044ebbea3c5ab07dbc1262f42c7b23c82914fe`
- `<COIN_X_ID>`, `<COIN_Y_ID>`: SUI coins to deposit
- `500000000`: Amount X (0.5 SUI)
- `1000000000`: Amount Y (1.0 SUI)
- `450000000`: Min LP X (10% slippage)
- `950000000`: Min LP Y (5% slippage)
- `1800000`: Deadline (30 min = 1800 sec)
- `0x6`: Clock object

**Expected Result:**
- ✅ LP Position NFT minted
- ✅ NFT ID returned (save this!)
- ✅ Liquidity added to pool
- ✅ Fees start accruing

---

#### 3.2 Verify NFT Minting

**Check wallet:**
```bash
sui client objects | grep "LPPosition"
```

**Check in frontend:**
- Go to `/positions`
- See your NFT card with:
  - NFT ID
  - Pool info
  - LP amount
  - Share of pool %
  - Unclaimed fees
- Click NFT to view details

---

### Phase 4: Swap Transactions 💱

#### 4.1 Execute Swap (X for Y)

**Using CLI:**

```bash
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module LiquidityPool \
  --function swap_x_for_y_entry \
  --type-args "0x2::sui::SUI" "0x2::sui::SUI" \
  --args \
    <POOL_ID> \
    0x6de8aeb412cb3119859f9fe3036b4b67fd5d22c7c16c9fd539b25155f6c90a47 \
    <COIN_X_ID> \
    100000000 \
    95000000 \
    1 \
    1 \
    1800000 \
    0x6 \
  --gas-budget 100000000
```

**Parameters:**
- `100000000`: Amount in (0.1 SUI)
- `95000000`: Min amount out (5% slippage)
- `1, 1`: Max price ratio (numerator/denominator)
- `1800000`: Deadline

**Expected Result:**
- ✅ Receives ~0.18 SUI (accounting for 0.3% fee)
- ✅ Pool reserves update
- ✅ Fees accrue to LP positions
- ✅ Swap event emitted

---

#### 4.2 Verify Swap Impact

**Check pool state:**
```bash
sui client object <POOL_ID> --json | jq '.data.content.fields'
```

Look for:
- `reserve_x` increased
- `reserve_y` decreased
- Price changed

**Check in frontend:**
- Go to pool detail → Swaps tab
- See swap history
- Verify amounts and timestamp

---

### Phase 5: Fee Claiming 💰

#### 5.1 Claim Accumulated Fees

After executing swaps (step 4), fees accumulate. Claim them:

**Using CLI:**

```bash
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module AMM \
  --function claim_fees_entry \
  --type-args "0x2::sui::SUI" "0x2::sui::SUI" \
  --args \
    <POOL_ID> \
    0x6de8aeb412cb3119859f9fe3036b4b67fd5d22c7c16c9fd539b25155f6c90a47 \
    <NFT_ID> \
    0x6 \
  --gas-budget 100000000
```

**Expected Result:**
- ✅ Fees transferred to your wallet
- ✅ Fee counters reset in NFT
- ✅ `FeesClaimed` event emitted

---

#### 5.2 Verify Fee Claim

**Check wallet balance:**
```bash
sui client gas
```

Balance should increase.

**Check in frontend:**
- Position detail shows "0" unclaimed fees
- Transaction history shows claim

---

### Phase 6: Advanced Features 🔥

#### 6.1 Auto-Compound Fees

Instead of claiming, reinvest fees back into the position:

```bash
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module AMM \
  --function auto_compound_entry \
  --type-args "0x2::sui::SUI" "0x2::sui::SUI" \
  --args \
    <POOL_ID> \
    0x6de8aeb412cb3119859f9fe3036b4b67fd5d22c7c16c9fd539b25155f6c90a47 \
    <NFT_ID> \
    0 \
    0 \
    0x6 \
  --gas-budget 100000000
```

**Expected Result:**
- ✅ Fees claimed + reinvested
- ✅ LP amount in NFT increases
- ✅ Compounding effect applied

---

#### 6.2 Add to Existing Position

Add more liquidity to your NFT position:

```bash
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module AMM \
  --function add_liquidity_to_position_entry \
  --type-args "0x2::sui::SUI" "0x2::sui::SUI" \
  --args \
    <POOL_ID> \
    0x6de8aeb412cb3119859f9fe3036b4b67fd5d22c7c16c9fd539b25155f6c90a47 \
    <NFT_ID> \
    <COIN_X_ID> \
    200000000 \
    <COIN_Y_ID> \
    400000000 \
    180000000 \
    380000000 \
    1800000 \
    0x6 \
  --gas-budget 100000000
```

**Expected Result:**
- ✅ LP amount increases
- ✅ Share of pool increases
- ✅ Initial deposit snapshot updated

---

#### 6.3 Remove Liquidity

Withdraw liquidity and burn/update NFT:

```bash
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module AMM \
  --function remove_liquidity_entry \
  --type-args "0x2::sui::SUI" "0x2::sui::SUI" \
  --args \
    <POOL_ID> \
    0x6de8aeb412cb3119859f9fe3036b4b67fd5d22c7c16c9fd539b25155f6c90a47 \
    <NFT_ID> \
    500000000 \
    450000000 \
    900000000 \
    0x6 \
  --gas-budget 100000000
```

**Parameters:**
- `500000000`: LP amount to remove
- `450000000`: Min amount X
- `900000000`: Min amount Y

**Expected Result:**
- ✅ Tokens returned to wallet
- ✅ LP amount in NFT decreases
- ✅ If LP amount reaches 0, NFT is burned

---

### Phase 7: Admin Functions 🔐

#### 7.1 Claim Protocol Fees (Owner Only)

If you're the factory owner:

```bash
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module AMM \
  --function claim_protocol_fees_entry \
  --type-args "0x2::sui::SUI" "0x2::sui::SUI" \
  --args \
    <POOL_ID> \
    0x254d3609c7cec9adec2ccd8f3d1166943e7bf204acaa636f94168b998383140c \
  --gas-budget 100000000
```

**Expected Result:**
- ✅ Protocol fees transferred to factory owner
- ✅ Factory's `protocol_fee_accum_x/y` reset

---

#### 7.2 Update Pool Fee (Owner Only)

Change the fee tier of a pool:

```bash
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module PoolFactory \
  --function update_pool_fee \
  --type-args "0x2::sui::SUI" "0x2::sui::SUI" \
  --args \
    0x254d3609c7cec9adec2ccd8f3d1166943e7bf204acaa636f94168b998383140c \
    <POOL_ID> \
    50 \
  --gas-budget 100000000
```

Changes fee to 0.5% (50 bps).

---

### Phase 8: Frontend E2E Testing 🎭

Now test everything through the frontend UI:

#### 8.1 Complete User Flow

1. **Connect Wallet**
   - [ ] Connect Sui Wallet
   - [ ] See balance

2. **Create Pool**
   - [ ] Go to Create Pool
   - [ ] Select tokens
   - [ ] Set fee: 0.3%
   - [ ] Add initial liquidity
   - [ ] Sign transaction
   - [ ] See success message
   - [ ] Copy pool ID

3. **View Pool**
   - [ ] Go to Pools
   - [ ] See new pool listed
   - [ ] Click to view details
   - [ ] Check reserves
   - [ ] Check price
   - [ ] Check APY

4. **Add Liquidity**
   - [ ] Click "Add Liquidity" tab
   - [ ] Enter amounts
   - [ ] See LP estimate
   - [ ] Set slippage tolerance
   - [ ] Click "Add Liquidity"
   - [ ] Sign transaction
   - [ ] NFT minted

5. **View Position**
   - [ ] Go to Positions
   - [ ] See NFT card
   - [ ] Click to view details
   - [ ] Check LP amount
   - [ ] Check unclaimed fees

6. **Execute Swap**
   - [ ] Go to Swap
   - [ ] Select tokens
   - [ ] Enter amount
   - [ ] See quote
   - [ ] Check price impact
   - [ ] Set slippage
   - [ ] Click "Swap"
   - [ ] Sign transaction
   - [ ] See success

7. **Claim Fees**
   - [ ] Go back to Position
   - [ ] See fees increased
   - [ ] Click "Claim Fees"
   - [ ] Sign transaction
   - [ ] Balance increases

8. **Auto-Compound**
   - [ ] After more swaps
   - [ ] Click "Auto-Compound"
   - [ ] LP amount increases

9. **Remove Liquidity**
   - [ ] Click "Remove Liquidity" tab
   - [ ] Enter amount to remove
   - [ ] See token amounts preview
   - [ ] Click "Remove"
   - [ ] Sign transaction
   - [ ] Tokens received

---

## 🐛 Debugging Tips

### Check Transaction Status

```bash
sui client transaction-block <DIGEST> --json
```

### View Object State

```bash
sui client object <OBJECT_ID> --json | jq
```

### Check Events

```bash
sui client events --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d
```

### View Wallet Objects

```bash
sui client objects
```

### Monitor Frontend Console

Open browser DevTools (F12) and watch for:
- Transaction signatures
- RPC errors
- Console logs

---

## 📊 Success Metrics

After completing all tests:

- [ ] ✅ 0 TypeScript errors
- [ ] ✅ All transactions succeed
- [ ] ✅ Pool state updates correctly
- [ ] ✅ NFTs mint and display
- [ ] ✅ Fees accrue and can be claimed
- [ ] ✅ Swaps execute with correct pricing
- [ ] ✅ UI updates reflect on-chain state
- [ ] ✅ No console errors
- [ ] ✅ Responsive design works

---

## 🎉 Next Steps

Once testing is complete:

1. **Deploy to Mainnet**
   - Update `.env` with mainnet RPC
   - Redeploy contracts
   - Reinitialize shared objects
   - Update frontend URLs

2. **Add Real Tokens**
   - Integrate with Sui token registry
   - Add USDC, USDT, WETH, etc.
   - Create production pools

3. **Add Analytics**
   - Track TVL
   - Monitor volume
   - Track user activity

4. **Monitoring & Alerts**
   - Set up Sentry for errors
   - Monitor RPC health
   - Track gas usage

5. **Marketing & Launch**
   - Create demo video
   - Write announcement post
   - Share on Twitter/Discord

---

## 📚 Additional Resources

- **Contract Source**: `/contracts/Amm/sources/`
- **Frontend Source**: `/frontend/src/`
- **Transaction Builders**: `/frontend/src/lib/transactionBuilders.ts`
- **Integration Report**: `/INTEGRATION_TEST_REPORT.md`
- **Test Suite Docs**: `/contracts/Amm/tests/TEST_SUITE_DOCUMENTATION.md`

---

## 🆘 Need Help?

- Check browser console for errors
- Review transaction on [Sui Explorer](https://suiexplorer.com/?network=testnet)
- Verify object IDs in `.env` are correct
- Ensure wallet has sufficient SUI for gas
- Check that shared objects are initialized

---

**Last Updated**: Integration objects initialized successfully
**Status**: ✅ Ready for comprehensive testing
