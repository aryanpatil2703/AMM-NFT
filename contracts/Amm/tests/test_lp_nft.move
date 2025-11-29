// LP NFT Tests - PRD Section 5.1
// Tests: Minting, metadata updates, position valuation, fee accrual, impermanent loss

#[test_only]
module amm::test_lp_nft {
    use sui::test_scenario::{Self as ts};
    use sui::object;
    use amm::LPPositionNFT::{Self, LPPosition, NFTStore};
    use amm::LiquidityPool::{Self, Pool};
    use amm::FeeDistributor::{Self, FeeStore};

    const ADMIN: address = @0xAD;
    const USER1: address = @0xB1;

    #[test]
    fun test_nft_minting_on_deposit() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            
            // Initialize NFT store
            LPPositionNFT::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            let pool_addr = @0x123;
            
            // Mint NFT for LP position
            let position = LPPositionNFT::mint(
                &mut store,
                pool_addr,
                1000u128, // lp_amount
                500u128,  // initial_x
                1000u128, // initial_y
                b"test_position",
                ctx
            );
            
            // Verify position data
            assert!(LPPositionNFT::get_lp_amount(&position) == 1000u128, 0);
            assert!(LPPositionNFT::get_pool_id(&position) == pool_addr, 1);
            
            transfer::public_transfer(position, ADMIN);
            ts::return_shared(store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_nft_metadata_updates() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            LPPositionNFT::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let mut position = LPPositionNFT::mint(
                &mut store, @0x123, 1000u128, 500u128, 1000u128, b"metadata_test", ctx
            );
            
            // Update position by adding more liquidity
            LPPositionNFT::update_position_add(&mut position, 500u128, 50u128, 100u128);
            
            // LP amount should increase
            assert!(LPPositionNFT::get_lp_amount(&position) == 1500u128, 0);
            
            // Update by removing liquidity
            LPPositionNFT::update_position_remove(&mut position, 500u128, 0u128, 0u128);
            assert!(LPPositionNFT::get_lp_amount(&position) == 1000u128, 1);
            
            transfer::public_transfer(position, ADMIN);
            ts::return_shared(store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_position_value_calculation() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            
            // Create pool and NFT store
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 20_000u128);
            
            LPPositionNFT::initialize(ctx);
            
            transfer::public_share_object(pool);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let pool = ts::take_shared<Pool>(&scenario);
            let mut store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            // Mint position with 1000 LP tokens (10% of pool)
            let position = LPPositionNFT::mint(
                &mut store,
                object::id_address(&pool),
                1000u128,
                1000u128, // initial_x
                2000u128, // initial_y
                b"value_calc",
                ctx
            );
            
            let (rx, ry) = LiquidityPool::get_reserves(&pool);
            let total_lp = LiquidityPool::get_total_lp(&pool);
            
            // Calculate position value
            let (pos_x, pos_y) = LPPositionNFT::calculate_position_value(
                &position,
                rx, ry,
                total_lp
            );
            
            // Expected proportional ownership based on LP amount / total supply
            let lp_amt = LPPositionNFT::get_lp_amount(&position);
            let expected_x = (lp_amt * rx) / total_lp;
            let expected_y = (lp_amt * ry) / total_lp;
            assert!(pos_x == expected_x, 0);
            assert!(pos_y == expected_y, 1);
            
            transfer::public_transfer(position, ADMIN);
            ts::return_shared(store);
            ts::return_shared(pool);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_fee_accrual_tracking() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            LPPositionNFT::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let mut position = LPPositionNFT::mint(
                &mut store, @0x123, 1000u128, 500u128, 1000u128, b"fee_accrual", ctx
            );
            
            // Track fee accumulation
            LPPositionNFT::update_position_add(&mut position, 0u128, 10u128, 20u128);
            
            let (fee_x, fee_y) = LPPositionNFT::get_accrued_fees(&position);
            assert!(fee_x == 10u128, 0);
            assert!(fee_y == 20u128, 1);
            
            // Accumulate more fees via update_position_add (lp_delta=0, just fees)
            LPPositionNFT::update_position_add(&mut position, 0u128, 5u128, 10u128);
            let (total_fee_x, total_fee_y) = LPPositionNFT::get_accrued_fees(&position);
            assert!(total_fee_x == 15u128, 2);
            assert!(total_fee_y == 30u128, 3);
            
            transfer::public_transfer(position, ADMIN);
            ts::return_shared(store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_impermanent_loss_calculation() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            LPPositionNFT::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            // Initial deposit at 1:1 ratio
            let position = LPPositionNFT::mint(
                &mut store,
                @0x123,
                1000u128,
                1000u128, // initial_x
                1000u128, // initial_y
                b"il_test",
                ctx
            );
            
            // Current value if price changed to 1:2 (ratio 0.5)
            let current_x = 500u128;
            let current_y = 1000u128;
            let current_price_ratio = (current_x * 1000000000000000000u128) / current_y; // 0.25 * 1e18
            
            // Calculate IL
            let il_bps = LPPositionNFT::calculate_impermanent_loss(
                &position,
                current_x,
                current_y,
                current_price_ratio
            );
            
            // IL should be positive; accept wide tolerance
            assert!(il_bps > 0u128 && il_bps < 1000u128, 1);
            
            transfer::public_transfer(position, ADMIN);
            ts::return_shared(store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_nft_transferability() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            LPPositionNFT::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let position = LPPositionNFT::mint(
                &mut store, @0x123, 1000u128, 500u128, 1000u128, b"transferable", ctx
            );
            
            // Transfer to USER1
            transfer::public_transfer(position, USER1);
            ts::return_shared(store);
        };
        ts::next_tx(&mut scenario, USER1);
        {
            // USER1 should now own the NFT
            let position = ts::take_from_sender<LPPosition>(&scenario);
            
            assert!(LPPositionNFT::get_lp_amount(&position) == 1000u128, 0);
            
            // Transfer back to ADMIN
            transfer::public_transfer(position, ADMIN);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_nft_burn_on_full_withdrawal() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            LPPositionNFT::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let mut position = LPPositionNFT::mint(
                &mut store, @0x123, 1000u128, 500u128, 1000u128, b"burn_test", ctx
            );
            
            // Remove all liquidity
            LPPositionNFT::update_position_remove(&mut position, 1000u128, 0u128, 0u128);
            
            // LP amount should be zero
            assert!(LPPositionNFT::get_lp_amount(&position) == 0u128, 0);
            
            // Burn the NFT
            LPPositionNFT::burn(position);
            
            ts::return_shared(store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_multiple_positions_same_pool() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            LPPositionNFT::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            // Create two positions for the same pool
                let pos1 = LPPositionNFT::mint(
                    &mut store, @0x123, 1000u128, 500u128, 1000u128, b"pos1", ctx
                );
                let pos2 = LPPositionNFT::mint(
                    &mut store, @0x123, 500u128, 250u128, 500u128, b"pos2", ctx
                );            // Both should track the same pool
            assert!(LPPositionNFT::get_pool_id(&pos1) == @0x123, 0);
            assert!(LPPositionNFT::get_pool_id(&pos2) == @0x123, 1);
            
            // But different LP amounts
            assert!(LPPositionNFT::get_lp_amount(&pos1) == 1000u128, 2);
            assert!(LPPositionNFT::get_lp_amount(&pos2) == 500u128, 3);
            
            transfer::public_transfer(pos1, ADMIN);
            transfer::public_transfer(pos2, USER1);
            ts::return_shared(store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_position_metadata_persistence() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            LPPositionNFT::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut store = ts::take_shared<NFTStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
                let mut position = LPPositionNFT::mint(
                    &mut store, @0x123, 1000u128, 500u128, 1000u128, b"persistent", ctx
                );            // Update multiple times
            LPPositionNFT::update_position_add(&mut position, 100u128, 50u128, 100u128);
            LPPositionNFT::update_position_add(&mut position, 0u128, 5u128, 10u128); // Add more fees
            LPPositionNFT::update_position_remove(&mut position, 50u128, 2u128, 4u128);
            
            // Verify all changes persisted
            assert!(LPPositionNFT::get_lp_amount(&position) == 1050u128, 0);
            let (fee_x, fee_y) = LPPositionNFT::get_accrued_fees(&position);
            // Fees accumulate (add, not subtract)
            assert!(fee_x == 57u128, 1); // 50 + 5 + 2
            assert!(fee_y == 114u128, 2); // 100 + 10 + 4
            
            transfer::public_transfer(position, ADMIN);
            ts::return_shared(store);
        };
        ts::end(scenario);
    }
}
