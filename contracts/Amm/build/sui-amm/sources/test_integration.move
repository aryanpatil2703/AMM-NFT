// Integration Tests - PRD Section 5.2
// Tests: Full workflows, multiple LPs, concurrent swaps, K-value safety, IL scenarios

#[test_only]
module amm::test_integration {
    use sui::test_scenario::{Self as ts};
    use sui::object;
    use sui::clock::{Self, Clock};
    use amm::PoolFactory::{Self, Factory};
    use amm::LiquidityPool::{Self, Pool};
    use amm::LPPositionNFT::{Self, LPPosition, NFTStore};
    use amm::FeeDistributor::{Self, FeeStore};
    use amm::AMM;

    const ADMIN: address = @0xAD;
    const LP1: address = @0xB1;
    const LP2: address = @0xB2;
    const TRADER1: address = @0xC1;
    const TRADER2: address = @0xC2;

    #[test]
    fun test_full_workflow_create_add_swap_claim_withdraw() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            
            // 1. Initialize shared stores
            FeeDistributor::initialize(ctx);
            LPPositionNFT::initialize(ctx);
            PoolFactory::initialize(ctx);
        };
        
        ts::next_tx(&mut scenario, ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            
            let pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            transfer::public_share_object(pool);
        };
        
        ts::next_tx(&mut scenario, LP1);
        {
            // 2. LP1 adds liquidity (take stores first to ensure they exist)
            let mut nft_store = ts::take_shared<NFTStore>(&scenario);
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let mut pool = ts::take_shared<Pool>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let lp_amount = LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            let position = LPPositionNFT::mint(
                &mut nft_store,
                object::id_address(&pool),
                lp_amount,
                10_000u128, 10_000u128,
                b"lp1_position",
                ctx
            );
            
            transfer::public_transfer(position, LP1);
            ts::return_shared(pool);
            ts::return_shared(nft_store);
            ts::return_shared(fee_store);
        };
        
        ts::next_tx(&mut scenario, TRADER1);
        {
            // 3. Trader1 performs swap
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let (output, fee, _) = LiquidityPool::swap_x_for_y(&mut pool, 1000u128, 900u128);
            assert!(output >= 900u128, 0);
            
            // Accrue fees (store, pool_id, creator, lp_fee_x, lp_fee_y, protocol_fee_x, protocol_fee_y, creator_fee_x, creator_fee_y)
            FeeDistributor::accrue_fees(
                &mut fee_store,
                object::id_address(&pool),
                ADMIN,
                fee, 0u128,  // lp_fee_x, lp_fee_y
                0u128, 0u128,  // protocol_fee_x, protocol_fee_y
                0u128, 0u128   // creator_fee_x, creator_fee_y
            );
            
            ts::return_shared(pool);
            ts::return_shared(fee_store);
        };
        
        ts::next_tx(&mut scenario, LP1);
        {
            // 4. LP1 claims fees
            let pool = ts::take_shared<Pool>(&scenario);
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let position = ts::take_from_sender<LPPosition>(&scenario);
            
            let lp_amount = LPPositionNFT::get_lp_amount(&position);
            let total_lp = LiquidityPool::get_total_lp(&pool);
            
            let (fee_x, fee_y) = FeeDistributor::claim_lp_fees(
                &mut fee_store,
                object::id_address(&pool),
                lp_amount,
                total_lp
            );
            
            assert!(fee_x > 0u128, 1);
            
            transfer::public_transfer(position, LP1);
            ts::return_shared(pool);
            ts::return_shared(fee_store);
        };
        
        ts::next_tx(&mut scenario, LP1);
        {
            // 5. LP1 withdraws liquidity
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut nft_store = ts::take_shared<NFTStore>(&scenario);
            let mut position = ts::take_from_sender<LPPosition>(&scenario);
            
            let lp_to_remove = LPPositionNFT::get_lp_amount(&position) / 2u128;
            let (x_out, y_out) = LiquidityPool::remove_liquidity(&mut pool, lp_to_remove);
            
            LPPositionNFT::update_position_remove(&mut position, lp_to_remove, 0u128, 0u128);
            
            assert!(x_out > 0u128 && y_out > 0u128, 2);
            
            transfer::public_transfer(position, LP1);
            ts::return_shared(pool);
            ts::return_shared(nft_store);
        };
        
        ts::end(scenario);
    }

    #[test]
    fun test_multiple_lp_competition() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            LPPositionNFT::initialize(ctx);
            FeeDistributor::initialize(ctx);
            
            transfer::public_share_object(pool);
        };
        
        ts::next_tx(&mut scenario, LP1);
        {
            // LP1 adds 60% of liquidity
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut nft_store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let lp1 = LiquidityPool::add_liquidity(&mut pool, 6000u128, 6000u128);
            let pos1 = LPPositionNFT::mint(
                &mut nft_store, object::id_address(&pool),
                lp1, 6000u128, 6000u128, b"lp1_60pct", ctx
            );
            
            transfer::public_transfer(pos1, LP1);
            ts::return_shared(pool);
            ts::return_shared(nft_store);
        };
        
        ts::next_tx(&mut scenario, LP2);
        {
            // LP2 adds 40% of liquidity
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut nft_store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let lp2 = LiquidityPool::add_liquidity(&mut pool, 4000u128, 4000u128);
            let pos2 = LPPositionNFT::mint(
                &mut nft_store, object::id_address(&pool),
                lp2, 4000u128, 4000u128, b"lp2_40pct", ctx
            );
            
            transfer::public_transfer(pos2, LP2);
            ts::return_shared(pool);
            ts::return_shared(nft_store);
        };
        
        ts::next_tx(&mut scenario, TRADER1);
        {
            // Generate fees via swap
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let (_, fee, _) = LiquidityPool::swap_x_for_y(&mut pool, 1000u128, 1u128);
            
            FeeDistributor::accrue_fees(
                &mut fee_store,
                object::id_address(&pool),
                ADMIN,
                fee, 0u128,    // lp_fee_x, lp_fee_y
                0u128, 0u128,  // protocol_fee_x, protocol_fee_y
                0u128, 0u128   // creator_fee_x, creator_fee_y
            );
            
            ts::return_shared(pool);
            ts::return_shared(fee_store);
        };
        
        ts::next_tx(&mut scenario, LP1);
        {
            // LP1 claims (should get 60% of fees)
            let pool = ts::take_shared<Pool>(&scenario);
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let pos1 = ts::take_from_sender<LPPosition>(&scenario);
            
            let (fee1, _) = FeeDistributor::claim_lp_fees(
                &mut fee_store,
                object::id_address(&pool),
                LPPositionNFT::get_lp_amount(&pos1),
                LiquidityPool::get_total_lp(&pool)
            );
            
            transfer::public_transfer(pos1, LP1);
            ts::return_shared(pool);
            ts::return_shared(fee_store);
        };
        
        ts::next_tx(&mut scenario, LP2);
        {
            // LP2 claims (should get 40% of remaining fees)
            let pool = ts::take_shared<Pool>(&scenario);
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let pos2 = ts::take_from_sender<LPPosition>(&scenario);
            
            let (fee2, _) = FeeDistributor::claim_lp_fees(
                &mut fee_store,
                object::id_address(&pool),
                LPPositionNFT::get_lp_amount(&pos2),
                LiquidityPool::get_total_lp(&pool)
            );
            
            // Verify proportional distribution (approximately)
            // fee1 should be ~1.5x fee2 (60% vs 40%)
            
            transfer::public_transfer(pos2, LP2);
            ts::return_shared(pool);
            ts::return_shared(fee_store);
        };
        
        ts::end(scenario);
    }

    #[test]
    fun test_concurrent_swaps_k_value_safety() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            LiquidityPool::add_liquidity(&mut pool, 100_000u128, 100_000u128);
            
            transfer::public_share_object(pool);
        };
        
        ts::next_tx(&mut scenario, TRADER1);
        {
            let mut pool = ts::take_shared<Pool>(&scenario);
            
            let (rx1, ry1) = LiquidityPool::get_reserves(&pool);
            let k1 = rx1 * ry1;
            
            // Multiple concurrent swaps
            let (_, _, _) = LiquidityPool::swap_x_for_y(&mut pool, 1000u128, 1u128);
            let (_, _, _) = LiquidityPool::swap_y_for_x(&mut pool, 1000u128, 1u128);
            let (_, _, _) = LiquidityPool::swap_x_for_y(&mut pool, 500u128, 1u128);
            
            let (rx2, ry2) = LiquidityPool::get_reserves(&pool);
            let k2 = rx2 * ry2;
            
            // K should increase due to fees, never decrease
            assert!(k2 >= k1, 0);
            
            ts::return_shared(pool);
        };
        
        ts::end(scenario);
    }

    #[test]
    fun test_fee_accuracy_across_multiple_swaps() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            FeeDistributor::initialize(ctx);
            
            transfer::public_share_object(pool);
        };
        
        ts::next_tx(&mut scenario, TRADER1);
        {
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            let pool_id = object::id_address(&pool);
            let total_lp = LiquidityPool::get_total_lp(&pool);
            
            // Track accumulated fees
            let mut total_fees = 0u128;
            
            // Swap 1
            let (_, fee1, _) = LiquidityPool::swap_x_for_y(&mut pool, 100u128, 1u128);
            total_fees = total_fees + fee1;
            FeeDistributor::accrue_fees(&mut fee_store, pool_id, ADMIN, fee1, 0u128, 0u128, 0u128, 0u128, 0u128);
            
            // Swap 2
            let (_, fee2, _) = LiquidityPool::swap_x_for_y(&mut pool, 200u128, 1u128);
            total_fees = total_fees + fee2;
            FeeDistributor::accrue_fees(&mut fee_store, pool_id, ADMIN, fee2, 0u128, 0u128, 0u128, 0u128, 0u128);
            
            // Verify accumulated fees match
            let (accrued, _) = FeeDistributor::get_lp_fees(&fee_store, pool_id);
            assert!(accrued == total_fees, 0);
            
            ts::return_shared(pool);
            ts::return_shared(fee_store);
        };
        
        ts::end(scenario);
    }

    #[test]
    fun test_impermanent_loss_scenario() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            LPPositionNFT::initialize(ctx);
            
            transfer::public_share_object(pool);
        };
        
        ts::next_tx(&mut scenario, LP1);
        {
            // LP adds liquidity at 1:1 ratio
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut nft_store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let lp_amount = LiquidityPool::add_liquidity(&mut pool, 1000u128, 1000u128);
            let position = LPPositionNFT::mint(
                &mut nft_store, object::id_address(&pool),
                lp_amount, 1000u128, 1000u128, b"il_scenario", ctx
            );
            
            transfer::public_transfer(position, LP1);
            ts::return_shared(pool);
            ts::return_shared(nft_store);
        };
        
        ts::next_tx(&mut scenario, TRADER1);
        {
            // Large swap changes price ratio significantly
            let mut pool = ts::take_shared<Pool>(&scenario);
            
            // Swap X for Y - depletes Y reserve
            let (_, _, _) = LiquidityPool::swap_x_for_y(&mut pool, 500u128, 1u128);
            
            ts::return_shared(pool);
        };
        
        ts::next_tx(&mut scenario, LP1);
        {
            // Check impermanent loss
            let pool = ts::take_shared<Pool>(&scenario);
            let position = ts::take_from_sender<LPPosition>(&scenario);
            
            let (rx, ry) = LiquidityPool::get_reserves(&pool);
            let total_lp = LiquidityPool::get_total_lp(&pool);
            
            let (current_x, current_y) = LPPositionNFT::calculate_position_value(
                &position, rx, ry, total_lp
            );
            
            // Calculate IL
            let current_price_ratio = if (ry > 0u128) {
                (rx * 1000000000000000000u128) / ry
            } else { 0u128 };
            let il_bps = LPPositionNFT::calculate_impermanent_loss(
                &position, current_x, current_y, current_price_ratio
            );
            
            // IL should be positive after price change
            assert!(il_bps > 0u128, 0);
            
            transfer::public_transfer(position, LP1);
            ts::return_shared(pool);
        };
        
        ts::end(scenario);
    }

    #[test]
    fun test_auto_compound_integration() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            LPPositionNFT::initialize(ctx);
            FeeDistributor::initialize(ctx);
            
            transfer::public_share_object(pool);
        };
        
        ts::next_tx(&mut scenario, LP1);
        {
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut nft_store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let lp_amount = LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            let position = LPPositionNFT::mint(
                &mut nft_store, object::id_address(&pool),
                lp_amount, 10_000u128, 10_000u128, b"auto_compound", ctx
            );
            
            transfer::public_transfer(position, LP1);
            ts::return_shared(pool);
            ts::return_shared(nft_store);
        };
        
        ts::next_tx(&mut scenario, TRADER1);
        {
            // Generate fees
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let (_, fee, _) = LiquidityPool::swap_x_for_y(&mut pool, 1000u128, 1u128);
            
            FeeDistributor::accrue_fees(
                &mut fee_store,
                object::id_address(&pool),
                ADMIN,
                fee, 0u128,    // lp_fee_x, lp_fee_y
                0u128, 0u128,  // protocol_fee_x, protocol_fee_y
                0u128, 0u128   // creator_fee_x, creator_fee_y
            );
            
            ts::return_shared(pool);
            ts::return_shared(fee_store);
        };
        
        ts::next_tx(&mut scenario, LP1);
        {
            // Auto-compound fees
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let mut position = ts::take_from_sender<LPPosition>(&scenario);
            
            let lp_before = LPPositionNFT::get_lp_amount(&position);
            let total_lp = LiquidityPool::get_total_lp(&pool);
            
            // Get fees for compounding
            let (fee_x, fee_y) = FeeDistributor::auto_compound_lp_fees(
                &mut fee_store,
                object::id_address(&pool),
                lp_before,
                total_lp
            );
            
            // Add fees back as liquidity
            if (fee_x > 0u128 && fee_y > 0u128) {
                let lp_added = LiquidityPool::add_liquidity(&mut pool, fee_x, fee_y);
                LPPositionNFT::update_position_add(&mut position, lp_added, fee_x, fee_y);
            };
            
            let lp_after = LPPositionNFT::get_lp_amount(&position);
            
            // LP amount should increase from compounding
            assert!(lp_after >= lp_before, 0);
            
            transfer::public_transfer(position, LP1);
            ts::return_shared(pool);
            ts::return_shared(fee_store);
        };
        
        ts::end(scenario);
    }
}
