# AMM NFT Deployment Information

## Sui Testnet Deployment

**Date:** November 30, 2025  
**Network:** Sui Testnet  
**Deployer:** 0x78815e4763c49bdd42cb7bdbfb31569dfe0130b35008d06493bede7d36397d0c

### Package Details

**Package ID:** `0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d`

**Transaction Digest:** `6sVzuxhMpa2UeWB8Ggs2Tnf762SxpTbrsQA3QcGQWwXd`

**UpgradeCap ID:** `0x865210b6d41a6b932e417da7eb98ceb1de5e29fe84537bf21e63a6b6305a6123`

### Deployed Modules

1. **AMM** - High-level orchestration for liquidity operations
2. **FeeDistributor** - Fee management and distribution
3. **LPPositionNFT** - NFT-based liquidity positions
4. **LiquidityPool** - Constant Product Market Maker (CPMM)
5. **PoolFactory** - Pool creation and registry
6. **SlippageProtection** - Protection mechanisms for swaps
7. **StableSwapPool** - StableSwap curve for stable pairs
8. **utils** - Mathematical utilities

### Explorer Links

- **Transaction:** https://testnet.suivision.xyz/txblock/6sVzuxhMpa2UeWB8Ggs2Tnf762SxpTbrsQA3QcGQWwXd
- **Package:** https://testnet.suivision.xyz/package/0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d

### Gas Costs

- **Storage Cost:** 143,852,800 MIST (0.143 SUI)
- **Computation Cost:** 2,000,000 MIST (0.002 SUI)
- **Total Cost:** 144,874,680 MIST (~0.145 SUI)

### Module Addresses

All modules are published under the package address:

```
0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d
```

To interact with these modules, use:

- `0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d::AMM`
- `0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d::PoolFactory`
- `0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d::LiquidityPool`
- etc.

### Next Steps

1. **Initialize Shared Objects** (if needed):

   - Create PoolFactory registry
   - Initialize FeeDistributor store
   - Set up NFT position store

2. **Test Contract Functions**:

   - Create a test pool
   - Add liquidity with NFT
   - Execute test swap
   - Verify fee distribution

3. **Frontend Integration**:
   - Use `@mysten/sui.js` SDK
   - Connect wallet (Sui Wallet, Suiet, etc.)
   - Build UI for pool interactions
   - Display NFT positions with metadata

### Contract Verification

✅ All 8 modules deployed successfully  
✅ 114/114 tests passing  
✅ Zero compilation errors  
✅ PRD requirements 100% satisfied

### Support

- **Repository:** https://github.com/aryanpatil2703/AMM-NFT
- **Sui Documentation:** https://docs.sui.io
- **Sui Discord:** https://discord.gg/sui
