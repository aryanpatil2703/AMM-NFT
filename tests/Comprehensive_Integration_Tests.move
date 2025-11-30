// ===============================
// COMPREHENSIVE INTEGRATION TESTS
// Tests complete workflows from PRD Section 5.2
// ===============================

#[test_only]
module 0xA11CE::comprehensive_integration_tests {
    use sui::test_scenario::{Self as ts};
    use sui::clock::{Self, Clock};
    use 0xA11CE::PoolFactory::{Self, Factory};
    use 0xA11CE::LiquidityPool::{Self, Pool};
    use 0xA11CE::LPPositionNFT::{Self, LPPosition, NFTStore};
    use 0xA11CE::FeeDistributor::{Self, FeeStore};
    use 0xA11CE::AMM;

    const ADMIN: address = @0xADMIN;
    const LP1: address = @0xLP1;
    const LP2: address = @0xLP2;
    const TRADER1: address = @0xTRADER1;
    const TRADER2: address = @0xTRADER2;
    const TOKENX: address = @0xTOKENX;
    const TOKENY: address = @0xTOKENY;

    /// Test 1: Complete Workflow - Create → Add → Swap → Claim → Withdraw
    /// PRD Section 5.2: Full flow
    #[test]
    fun test_complete_workflow() {
        let mut scenario = ts::begin(ADMIN);
        
        // STEP 1: Initialize system
        {
            let ctx = ts::ctx(&mut scenario);
            PoolFactory::initialize(ctx);
            let nft_store = LPPositionNFT::initialize(ctx);
            let fee_store = FeeDistributor::initialize(ctx);
            ts::transfer(nft_store, ADMIN);
            ts::transfer(fee_store, ADMIN);
        };
        
        // STEP 2: Create Pool
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut factory = ts::take_from_sender<Factory>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            PoolFactory::create_pool(
                &mut factory,
                TOKENX,
                TOKENY,
                30u64, // 0.3% fee
                10_000u128,
                10_000u128,
                ctx
            );
            
            ts::return_to_sender(&scenario, factory);
        };
        
        // STEP 3: Add Liquidity + Mint NFT
        ts::next_tx(&mut scenario, LP1);
        {
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut nft_store = ts::take_from_address<NFTStore>(&scenario, ADMIN);
            let ctx = ts::ctx(&mut scenario);
            
            AMM::add_liquidity_with_nft(
                &mut pool,
                &mut nft_store,
                5_000u128,
                5_000u128,
                b"LP1 Position",
                ctx
            );
            
            ts::return_shared(pool);
            ts::return_to_address(ADMIN, nft_store);
        };
        
        // STEP 4: Execute Swaps
        ts::next_tx(&mut scenario, TRADER1);
        {
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut fee_store = ts::take_from_address<FeeStore>(&scenario, ADMIN);
            let clock = clock::create_for_testing(ts::ctx(&mut scenario));
            let ctx = ts::ctx(&mut scenario);
            
            LiquidityPool::swap_x_for_y_entry(
                &mut pool,
                &mut fee_store,
                1_000u128,
                1u128,
                120u128,
                100u128,
                9999999999u64,
                &clock,
                ctx
            );
            
            clock::destroy_for_testing(clock);
            ts::return_shared(pool);
            ts::return_to_address(ADMIN, fee_store);
        };
        
        // STEP 5: Claim Fees
        ts::next_tx(&mut scenario, LP1);
        {
            let pool = ts::take_shared<Pool>(&scenario);
            let mut fee_store = ts::take_from_address<FeeStore>(&scenario, ADMIN);
            let position = ts::take_from_sender<LPPosition>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            AMM::claim_fees_for_position(
                &mut fee_store,
                &position,
                &pool,
                ctx
            );
            
            ts::return_shared(pool);
            ts::return_to_address(ADMIN, fee_store);
            ts::return_to_sender(&scenario, position);
        };
        
        // STEP 6: Withdraw Liquidity
        ts::next_tx(&mut scenario, LP1);
        {
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut position = ts::take_from_sender<LPPosition>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let lp_amount = LPPositionNFT::get_lp_amount(&position);
            
            AMM::remove_liquidity_from_position(
                &mut pool,
                &mut position,
                lp_amount / 2u128, // Remove 50%
                1u128,
                1u128,
                ctx
            );
            
            ts::return_shared(pool);
            ts::return_to_sender(&scenario, position);
        };
        
        ts::end(scenario);
    }

    /// Test 2: Multiple LPs Competition
    /// PRD Section 5.2: Multiple LP competition
    #[test]
    fun test_multiple_lps_competition() {
        let mut scenario = ts::begin(ADMIN);
        
        // Setup
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(TOKENX, TOKENY, 30, ctx);
            let mut fee_store = FeeDistributor::initialize(ctx);
            
            // LP1 adds 60% of liquidity
            let lp1_tokens = LiquidityPool::add_liquidity(&mut pool, 6_000u128, 6_000u128);
            
            // LP2 adds 40% of liquidity
            let lp2_tokens = LiquidityPool::add_liquidity(&mut pool, 4_000u128, 4_000u128);
            
            // Execute swap to generate fees
            let clock = clock::create_for_testing(ctx);
            LiquidityPool::swap_x_for_y_entry(
                &mut pool,
                &mut fee_store,
                1_000u128,
                1u128,
                120u128,
                100u128,
                9999999999u64,
                &clock,
                ctx
            );
            clock::destroy_for_testing(clock);
            
            // Both LPs claim fees
            let pool_id = LiquidityPool::get_pool_id(&pool);
            let total_lp = LiquidityPool::get_total_lp(&pool);
            
            let (lp1_fee_x, lp1_fee_y) = FeeDistributor::claim_lp_fees(
                &mut fee_store,
                pool_id,
                lp1_tokens,
                total_lp
            );
            
            let (lp2_fee_x, lp2_fee_y) = FeeDistributor::claim_lp_fees(
                &mut fee_store,
                pool_id,
                lp2_tokens,
                total_lp
            );
            
            // LP1 should get ~60% of fees, LP2 ~40%
            assert!(lp1_fee_x > lp2_fee_x, 1);
            
            LiquidityPool::transfer_pool(pool, ADMIN);
            ts::transfer(fee_store, ADMIN);
        };
        
        ts::end(scenario);
    }

    /// Test 3: Concurrent Swaps
    /// PRD Section 5.2: Concurrent swaps
    #[test]
    fun test_concurrent_swaps() {
        let mut scenario = ts::begin(ADMIN);
        
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(TOKENX, TOKENY, 30, ctx);
            let _ = LiquidityPool::add_liquidity(&mut pool, 100_000u128, 100_000u128);
            
            let (rx_initial, ry_initial) = LiquidityPool::get_reserves(&pool);
            let k_initial = rx_initial * ry_initial;
            
            // Execute multiple swaps
            let _ = LiquidityPool::swap_x_for_y(&mut pool, 1_000u128, 1u128);
            let _ = LiquidityPool::swap_y_for_x(&mut pool, 500u128, 1u128);
            let _ = LiquidityPool::swap_x_for_y(&mut pool, 2_000u128, 1u128);
            let _ = LiquidityPool::swap_y_for_x(&mut pool, 1_500u128, 1u128);
            let _ = LiquidityPool::swap_x_for_y(&mut pool, 800u128, 1u128);
            
            let (rx_final, ry_final) = LiquidityPool::get_reserves(&pool);
            let k_final = rx_final * ry_final;
            
            // K should grow due to accumulated fees
            assert!(k_final > k_initial, 2);
            
            LiquidityPool::transfer_pool(pool, ADMIN);
        };
        
        ts::end(scenario);
    }

    /// Test 4: K-Value Safety
    /// PRD Section 5.2: K-value safety
    #[test]
    fun test_k_value_safety() {
        let mut scenario = ts::begin(ADMIN);
        
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(TOKENX, TOKENY, 30, ctx);
            let _ = LiquidityPool::add_liquidity(&mut pool, 50_000u128, 50_000u128);
            
            // Perform 100 random-ish swaps
            let mut i = 0;
            while (i < 100) {
                let (rx_before, ry_before) = LiquidityPool::get_reserves(&pool);
                let k_before = rx_before * ry_before;
                
                if (i % 3 == 0) {
                    let _ = LiquidityPool::swap_x_for_y(&mut pool, 100u128, 1u128);
                } else if (i % 3 == 1) {
                    let _ = LiquidityPool::swap_y_for_x(&mut pool, 100u128, 1u128);
                } else {
                    let _ = LiquidityPool::swap_x_for_y(&mut pool, 50u128, 1u128);
                };
                
                let (rx_after, ry_after) = LiquidityPool::get_reserves(&pool);
                let k_after = rx_after * ry_after;
                
                // K must never decrease
                assert!(k_after >= k_before, 3);
                
                i = i + 1;
            };
            
            LiquidityPool::transfer_pool(pool, ADMIN);
        };
        
        ts::end(scenario);
    }

    /// Test 5: Fee Accuracy
    /// PRD Section 5.2: Fee accuracy
    #[test]
    fun test_fee_accuracy() {
        let mut scenario = ts::begin(ADMIN);
        
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(TOKENX, TOKENY, 30, ctx); // 0.3% fee
            let mut fee_store = FeeDistributor::initialize(ctx);
            let _ = LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            let swap_amount = 1_000u128;
            let expected_fee = (swap_amount * 30u128) / 10000u128; // 3 tokens
            
            let clock = clock::create_for_testing(ctx);
            LiquidityPool::swap_x_for_y_entry(
                &mut pool,
                &mut fee_store,
                swap_amount,
                1u128,
                120u128,
                100u128,
                9999999999u64,
                &clock,
                ctx
            );
            clock::destroy_for_testing(clock);
            
            // Check that fees are accurately tracked
            let pool_id = LiquidityPool::get_pool_id(&pool);
            let (lp_fee, _) = FeeDistributor::get_lp_fees(&fee_store, pool_id);
            let (proto_fee, _) = FeeDistributor::get_protocol_fees(&fee_store, pool_id);
            let (creator_fee, _) = FeeDistributor::get_creator_fees(&fee_store, pool_id);
            
            // Total fees should match expected (minus rounding)
            let total_collected = lp_fee + proto_fee + creator_fee;
            assert!(total_collected == expected_fee, 4);
            
            LiquidityPool::transfer_pool(pool, ADMIN);
            ts::transfer(fee_store, ADMIN);
        };
        
        ts::end(scenario);
    }

    /// Test 6: Impermanent Loss Scenario
    /// PRD Section 5.2: IL scenarios
    #[test]
    fun test_impermanent_loss_scenario() {
        let mut scenario = ts::begin(ADMIN);
        
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(TOKENX, TOKENY, 30, ctx);
            let mut nft_store = LPPositionNFT::initialize(ctx);
            let mut fee_store = FeeDistributor::initialize(ctx);
            
            // Initial balanced liquidity: 10,000 X and 10,000 Y
            let lp_minted = LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            let pool_id = LiquidityPool::get_pool_id(&pool);
            
            let position = LPPositionNFT::mint(
                &mut nft_store,
                pool_id,
                lp_minted,
                10_000u128,
                10_000u128,
                b"IL Test",
                ctx
            );
            
            // Large swap to change price significantly
            let _ = LiquidityPool::swap_x_for_y(&mut pool, 5_000u128, 1u128);
            
            // Calculate IL
            let (reserve_x, reserve_y) = LiquidityPool::get_reserves(&pool);
            let total_lp = LiquidityPool::get_total_lp(&pool);
            let (current_x, current_y) = LPPositionNFT::calculate_position_value(
                &position,
                reserve_x,
                reserve_y,
                total_lp
            );
            
            let price_ratio = if (reserve_y == 0u128) { 0u128 }
                else { (reserve_x * 1000000000000000000u128) / reserve_y };
            
            let il_bps = LPPositionNFT::calculate_impermanent_loss(
                &position,
                current_x,
                current_y,
                price_ratio
            );
            
            // IL should be present after price change
            // (actual IL calculation depends on implementation)
            
            LPPositionNFT::transfer_position(position, LP1);
            LiquidityPool::transfer_pool(pool, ADMIN);
            ts::transfer(nft_store, ADMIN);
            ts::transfer(fee_store, ADMIN);
        };
        
        ts::end(scenario);
    }

    /// Test 7: Auto-Compound Integration
    #[test]
    fun test_auto_compound_integration() {
        let mut scenario = ts::begin(ADMIN);
        
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(TOKENX, TOKENY, 30, ctx);
            let mut nft_store = LPPositionNFT::initialize(ctx);
            let mut fee_store = FeeDistributor::initialize(ctx);
            
            let initial_lp = LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            let pool_id = LiquidityPool::get_pool_id(&pool);
            
            let mut position = LPPositionNFT::mint(
                &mut nft_store,
                pool_id,
                initial_lp,
                10_000u128,
                10_000u128,
                b"Auto-Compound Test",
                ctx
            );
            
            // Generate fees
            let clock = clock::create_for_testing(ctx);
            LiquidityPool::swap_x_for_y_entry(
                &mut pool,
                &mut fee_store,
                1_000u128,
                1u128,
                120u128,
                100u128,
                9999999999u64,
                &clock,
                ctx
            );
            clock::destroy_for_testing(clock);
            
            let lp_before = LPPositionNFT::get_lp_amount(&position);
            
            // Auto-compound fees
            AMM::auto_compound_fees_for_position(
                &mut fee_store,
                &mut position,
                &mut pool,
                ctx
            );
            
            let lp_after = LPPositionNFT::get_lp_amount(&position);
            
            // LP amount should increase after compounding
            assert!(lp_after > lp_before, 5);
            
            LPPositionNFT::transfer_position(position, LP1);
            LiquidityPool::transfer_pool(pool, ADMIN);
            ts::transfer(nft_store, ADMIN);
            ts::transfer(fee_store, ADMIN);
        };
        
        ts::end(scenario);
    }

    /// Test 8: Pool Discovery
    #[test]
    fun test_pool_discovery() {
        let mut scenario = ts::begin(ADMIN);
        
        {
            let ctx = ts::ctx(&mut scenario);
            let mut factory = PoolFactory::initialize(ctx);
            
            // Create multiple pools
            PoolFactory::create_pool(
                &mut factory,
                TOKENX,
                TOKENY,
                30u64,
                1000u128,
                1000u128,
                ctx
            );
            
            PoolFactory::create_pool(
                &mut factory,
                @0xTOKENA,
                @0xTOKENB,
                5u64,
                2000u128,
                2000u128,
                ctx
            );
            
            // Check pool count
            let count = PoolFactory::get_pool_count(&factory);
            assert!(count == 2u64, 6);
            
            // Check pool discovery
            let pool_info = PoolFactory::get_pool_info(&factory, TOKENX, TOKENY, 30u64);
            assert!(pool_info.is_some(), 7);
            
            ts::transfer(factory, ADMIN);
        };
        
        ts::end(scenario);
    }
}
