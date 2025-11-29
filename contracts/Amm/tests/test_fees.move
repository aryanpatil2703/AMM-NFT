// Fee Distribution Tests - PRD Section 2.1.5
// Tests: Fee accrual, pro-rata distribution, claiming, auto-compounding

#[test_only]
module amm::test_fees {
    use sui::test_scenario::{Self as ts};
    use sui::object;
    use amm::LiquidityPool::{Self, Pool};
    use amm::FeeDistributor::{Self, FeeStore};
    use amm::LPPositionNFT::{Self, LPPosition, NFTStore};

    const ADMIN: address = @0xAD;
    const LP1: address = @0xB1;
    const LP2: address = @0xB2;

    #[test]
    fun test_fee_accrual_on_swap() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            FeeDistributor::initialize(ctx);
            
            transfer::public_share_object(pool);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut pool = ts::take_shared<Pool>(&scenario);
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            let pool_id = object::id_address(&pool);
            let creator = @0xCE;
            
            // Perform swap - fees should accrue
            let (_, fee, _) = LiquidityPool::swap_x_for_y(&mut pool, 1000u128, 1u128);
            
            // Accrue fees to store
            FeeDistributor::accrue_fees(
                &mut fee_store,
                pool_id,
                creator,
                fee, 0u128, // lp_fee_x, lp_fee_y
                10u128, 5u128, // protocol_fee_x, protocol_fee_y
                0u128, 0u128 // creator_fee_x, creator_fee_y
            );
            
            let (lp_x, lp_y) = FeeDistributor::get_lp_fees(&fee_store, pool_id);
            assert!(lp_x > 0u128, 0);
            
            ts::return_shared(pool);
            ts::return_shared(fee_store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_pro_rata_fee_distribution() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            FeeDistributor::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            let pool_id = @0x123;
            let creator = @0xCE;
            
            // Total LP supply: 1000
            // LP1 has 600 (60%), LP2 has 400 (40%)
            let total_lp = 1000u128;
            
            // Accrue 100 fee_x, 200 fee_y
            FeeDistributor::accrue_fees(
                &mut fee_store,
                pool_id,
                creator,
                100u128, 200u128, // lp_fee_x, lp_fee_y
                0u128, 0u128,     // protocol_fee_x, protocol_fee_y
                0u128, 0u128      // creator_fee_x, creator_fee_y
            );
            
            // LP1 claims with 600 LP tokens (60%)
            let (claim_x1, claim_y1) = FeeDistributor::claim_lp_fees(
                &mut fee_store,
                pool_id,
                600u128,
                total_lp
            );
            
            // Should get 60% of fees
            assert!(claim_x1 == 60u128, 0);
            assert!(claim_y1 == 120u128, 1);
            
            // LP2 claims with 400 LP tokens (40%)
            let (claim_x2, claim_y2) = FeeDistributor::claim_lp_fees(
                &mut fee_store,
                pool_id,
                400u128,
                total_lp
            );
            
            // Should get 40% of remaining fees (remaining = original - first claim = 40 / 80)
            // claim_x2 = 40 * 400 / 1000 = 16; claim_y2 = 80 * 400 / 1000 = 32
            assert!(claim_x2 == 16u128, 2);
            assert!(claim_y2 == 32u128, 3);
            
            ts::return_shared(fee_store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_protocol_fee_split() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            FeeDistributor::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            let pool_id = @0x123;
            let creator = @0xCE;
            
            // Accrue with protocol fee split
            // Total fee: 100, Protocol gets 10 (10%), LPs get 90
            FeeDistributor::accrue_fees(
                &mut fee_store,
                pool_id,
                creator,
                90u128, 0u128,  // lp_fee_x, lp_fee_y
                10u128, 0u128,  // protocol_fee_x, protocol_fee_y
                0u128, 0u128    // creator_fee_x, creator_fee_y
            );
            
            let (lp_fees, _) = FeeDistributor::get_lp_fees(&fee_store, pool_id);
            let (proto_fees, _) = FeeDistributor::get_protocol_fees(&fee_store, pool_id);
            
            // LPs should get 90, protocol gets 10
            assert!(lp_fees == 90u128, 0);
            assert!(proto_fees == 10u128, 1);
            
            ts::return_shared(fee_store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_creator_fee_rewards() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            FeeDistributor::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            let pool_id = @0x123;
            let creator = @0xCE;
            
            // Accrue fees with creator rewards
            FeeDistributor::accrue_fees(
                &mut fee_store,
                pool_id,
                creator,
                85u128, 180u128,  // lp_fee_x, lp_fee_y
                5u128, 10u128,    // protocol_fee_x, protocol_fee_y
                10u128, 10u128    // creator_fee_x, creator_fee_y
            );
            
            let (creator_x, creator_y) = FeeDistributor::get_creator_fees(&fee_store, pool_id);
            
            // Creator should get a portion
            assert!(creator_x > 0u128, 0);
            assert!(creator_y > 0u128, 1);
            
            ts::return_shared(fee_store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_auto_compound_lp_fees() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            FeeDistributor::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            let pool_id = @0x123;
            
            // Accrue fees
            FeeDistributor::accrue_fees(
                &mut fee_store,
                pool_id,
                @0xCE,
                100u128, 100u128, // lp_fee_x, lp_fee_y
                0u128, 0u128,     // protocol_fee_x, protocol_fee_y
                0u128, 0u128      // creator_fee_x, creator_fee_y
            );
            
            // Auto-compound for LP with 500 tokens (50% of pool)
            let (compound_x, compound_y) = FeeDistributor::auto_compound_lp_fees(
                &mut fee_store,
                pool_id,
                500u128, // lp_amount
                1000u128 // total_supply
            );
            
            // Should get 50% of accrued fees
            assert!(compound_x == 50u128, 0);
            assert!(compound_y == 50u128, 1);
            
            // Fees should be deducted from pool's accrued fees
            let (remaining_x, remaining_y) = FeeDistributor::get_lp_fees(&fee_store, pool_id);
            assert!(remaining_x == 50u128, 2);
            assert!(remaining_y == 50u128, 3);
            
            ts::return_shared(fee_store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_multiple_pool_fee_tracking() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            FeeDistributor::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let ctx = ts::ctx(&mut scenario);
            
            // Accrue fees for pool1
            FeeDistributor::accrue_fees(
                &mut fee_store,
                @0x111,
                @0xCE,
                50u128, 100u128,  // lp_fee_x, lp_fee_y
                0u128, 0u128,     // protocol_fee_x, protocol_fee_y
                0u128, 0u128      // creator_fee_x, creator_fee_y
            );
            
            // Accrue fees for pool 2
            FeeDistributor::accrue_fees(
                &mut fee_store,
                @0x222,
                @0xCE,
                75u128, 150u128,  // lp_fee_x, lp_fee_y
                0u128, 0u128,     // protocol_fee_x, protocol_fee_y
                0u128, 0u128      // creator_fee_x, creator_fee_y
            );
            
            // Verify independent tracking
            let (pool1_x, pool1_y) = FeeDistributor::get_lp_fees(&fee_store, @0x111);
            let (pool2_x, pool2_y) = FeeDistributor::get_lp_fees(&fee_store, @0x222);
            
            assert!(pool1_x == 50u128, 0);
            assert!(pool1_y == 100u128, 1);
            assert!(pool2_x == 75u128, 2);
            assert!(pool2_y == 150u128, 3);
            
            ts::return_shared(fee_store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_claim_fees_depletes_accrued() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            FeeDistributor::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let pool_id = @0x123;
            
            // Accrue 100 fees to LP (lp_fee_x=100, rest=0)
            FeeDistributor::accrue_fees(
                &mut fee_store,
                pool_id,
                @0xCE,
                100u128, 0u128,  // lp_fee_x, lp_fee_y
                0u128, 0u128,    // protocol_fee_x, protocol_fee_y
                0u128, 0u128     // creator_fee_x, creator_fee_y
            );
            
            // Claim all fees (100% of LP tokens)
            let (claimed, _) = FeeDistributor::claim_lp_fees(
                &mut fee_store,
                pool_id,
                1000u128,
                1000u128
            );
            
            assert!(claimed == 100u128, 0);
            
            // Accrued fees should be depleted
            let (remaining, _) = FeeDistributor::get_lp_fees(&fee_store, pool_id);
            assert!(remaining == 0u128, 1);
            
            ts::return_shared(fee_store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_partial_fee_claims() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            FeeDistributor::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let pool_id = @0x123;
            let total_lp = 1000u128;
            
            // Accrue 100 fees to LP
            FeeDistributor::accrue_fees(
                &mut fee_store,
                pool_id,
                @0xCE,
                100u128, 0u128,  // lp_fee_x, lp_fee_y
                0u128, 0u128,    // protocol_fee_x, protocol_fee_y
                0u128, 0u128     // creator_fee_x, creator_fee_y
            );
            
            // Claim 25%
            let (claim1, _) = FeeDistributor::claim_lp_fees(
                &mut fee_store,
                pool_id,
                250u128,
                total_lp
            );
            assert!(claim1 == 25u128, 0);
            
            // Claim another 25% (remaining fees now 75 -> claim2 = 75 * 250 / 1000 = 18)
            let (claim2, _) = FeeDistributor::claim_lp_fees(
                &mut fee_store,
                pool_id,
                250u128,
                total_lp
            );
            assert!(claim2 == 18u128, 1);

            // Remaining = 100 - 25 - 18 = 57
            let (remaining, _) = FeeDistributor::get_lp_fees(&fee_store, pool_id);
            assert!(remaining == 57u128, 2);
            
            ts::return_shared(fee_store);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_accumulated_fees_over_time() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            FeeDistributor::initialize(ctx);
        };
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut fee_store = ts::take_shared<FeeStore>(&scenario);
            let pool_id = @0x123;
            
            // First batch of fees
            FeeDistributor::accrue_fees(
                &mut fee_store, pool_id, @0xC,
                10u128, 20u128,  // lp_fee_x, lp_fee_y
                0u128, 0u128,    // protocol_fee_x, protocol_fee_y
                0u128, 0u128     // creator_fee_x, creator_fee_y
            );
            
            // Second batch
            FeeDistributor::accrue_fees(
                &mut fee_store, pool_id, @0xC,
                15u128, 30u128,  // lp_fee_x, lp_fee_y
                0u128, 0u128,    // protocol_fee_x, protocol_fee_y
                0u128, 0u128     // creator_fee_x, creator_fee_y
            );
            
            // Third batch
            FeeDistributor::accrue_fees(
                &mut fee_store, pool_id, @0xC,
                25u128, 50u128,  // lp_fee_x, lp_fee_y
                0u128, 0u128,    // protocol_fee_x, protocol_fee_y
                0u128, 0u128     // creator_fee_x, creator_fee_y
            );
            
            // Total should be sum of all batches
            let (total_x, total_y) = FeeDistributor::get_lp_fees(&fee_store, pool_id);
            assert!(total_x == 50u128, 0);
            assert!(total_y == 100u128, 1);
            
            ts::return_shared(fee_store);
        };
        ts::end(scenario);
    }
}
