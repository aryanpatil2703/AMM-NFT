// ===============================
// COMPREHENSIVE FEE DISTRIBUTOR TESTS
// Tests all fee distribution from PRD
// ===============================

#[test_only]
module 0xA11CE::comprehensive_fee_tests {
    use sui::test_scenario::{Self as ts};
    use 0xA11CE::FeeDistributor::{Self, FeeStore};
    use 0xA11CE::utils;

    const ADMIN: address = @0xADMIN;
    const POOL1: address = @0xPOOL1;
    const POOL2: address = @0xPOOL2;
    const CREATOR: address = @0xCREATOR;

    /// Test 1: Fee Accrual
    /// PRD Section 2.1.5: Aggregate swap fees
    #[test]
    fun test_fee_accrual() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut store = FeeDistributor::initialize(ctx);
            
            // Accrue fees for a pool
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                1000u128, 500u128,  // LP fees
                200u128, 100u128,   // Protocol fees
                50u128, 25u128      // Creator fees
            );
            
            // Check LP fees
            let (lp_x, lp_y) = FeeDistributor::get_lp_fees(&store, POOL1);
            assert!(lp_x == 1000u128, 1);
            assert!(lp_y == 500u128, 2);
            
            // Check protocol fees
            let (proto_x, proto_y) = FeeDistributor::get_protocol_fees(&store, POOL1);
            assert!(proto_x == 200u128, 3);
            assert!(proto_y == 100u128, 4);
            
            // Check creator fees
            let (creator_x, creator_y) = FeeDistributor::get_creator_fees(&store, POOL1);
            assert!(creator_x == 50u128, 5);
            assert!(creator_y == 25u128, 6);
            
            ts::transfer(store, ADMIN);
        };
        ts::end(scenario);
    }

    /// Test 2: Pro-Rata Fee Distribution
    /// PRD Section 2.1.5: Pro-rata allocation to LPs
    #[test]
    fun test_prorata_distribution() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut store = FeeDistributor::initialize(ctx);
            
            // Accrue 1000 X and 1000 Y as LP fees
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                1000u128, 1000u128,
                0u128, 0u128,
                0u128, 0u128
            );
            
            // LP owns 25% of pool (2500 out of 10000 LP tokens)
            let (claim_x, claim_y) = FeeDistributor::claim_lp_fees(
                &mut store,
                POOL1,
                2500u128,  // lp_amount
                10_000u128 // total_supply
            );
            
            // Should get 25% of fees
            assert!(claim_x == 250u128, 7);
            assert!(claim_y == 250u128, 8);
            
            // Remaining fees should be 75%
            let (remaining_x, remaining_y) = FeeDistributor::get_lp_fees(&store, POOL1);
            assert!(remaining_x == 750u128, 9);
            assert!(remaining_y == 750u128, 10);
            
            ts::transfer(store, ADMIN);
        };
        ts::end(scenario);
    }

    /// Test 3: Multiple Fee Claims
    #[test]
    fun test_multiple_fee_claims() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut store = FeeDistributor::initialize(ctx);
            
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                10_000u128, 10_000u128,
                0u128, 0u128,
                0u128, 0u128
            );
            
            // First LP claims 10%
            let (claim1_x, claim1_y) = FeeDistributor::claim_lp_fees(
                &mut store,
                POOL1,
                1000u128,
                10_000u128
            );
            assert!(claim1_x == 1000u128, 11);
            assert!(claim1_y == 1000u128, 12);
            
            // Second LP claims 20%
            let (claim2_x, claim2_y) = FeeDistributor::claim_lp_fees(
                &mut store,
                POOL1,
                2000u128,
                10_000u128
            );
            assert!(claim2_x == 1800u128, 13); // 20% of remaining 9000
            assert!(claim2_y == 1800u128, 14);
            
            ts::transfer(store, ADMIN);
        };
        ts::end(scenario);
    }

    /// Test 4: Protocol Fee Claiming
    #[test]
    fun test_protocol_fee_claim() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut store = FeeDistributor::initialize(ctx);
            
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                0u128, 0u128,
                5000u128, 3000u128,
                0u128, 0u128
            );
            
            let (proto_x, proto_y) = FeeDistributor::claim_protocol_fees(&mut store, POOL1);
            assert!(proto_x == 5000u128, 15);
            assert!(proto_y == 3000u128, 16);
            
            // Fees should be zeroed after claim
            let (remaining_x, remaining_y) = FeeDistributor::get_protocol_fees(&store, POOL1);
            assert!(remaining_x == 0u128, 17);
            assert!(remaining_y == 0u128, 18);
            
            ts::transfer(store, ADMIN);
        };
        ts::end(scenario);
    }

    /// Test 5: Creator Fee Claiming
    #[test]
    fun test_creator_fee_claim() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut store = FeeDistributor::initialize(ctx);
            
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                0u128, 0u128,
                0u128, 0u128,
                1000u128, 800u128
            );
            
            let (creator_x, creator_y) = FeeDistributor::claim_creator_fees(&mut store, POOL1);
            assert!(creator_x == 1000u128, 19);
            assert!(creator_y == 800u128, 20);
            
            // Fees should be zeroed
            let (remaining_x, remaining_y) = FeeDistributor::get_creator_fees(&store, POOL1);
            assert!(remaining_x == 0u128, 21);
            assert!(remaining_y == 0u128, 22);
            
            ts::transfer(store, ADMIN);
        };
        ts::end(scenario);
    }

    /// Test 6: Multiple Pools Fee Tracking
    #[test]
    fun test_multiple_pools() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut store = FeeDistributor::initialize(ctx);
            
            // Accrue fees for pool 1
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                1000u128, 1000u128,
                100u128, 100u128,
                10u128, 10u128
            );
            
            // Accrue fees for pool 2
            FeeDistributor::accrue_fees(
                &mut store,
                POOL2,
                CREATOR,
                2000u128, 2000u128,
                200u128, 200u128,
                20u128, 20u128
            );
            
            // Check pool 1 fees
            let (pool1_lp_x, _) = FeeDistributor::get_lp_fees(&store, POOL1);
            assert!(pool1_lp_x == 1000u128, 23);
            
            // Check pool 2 fees
            let (pool2_lp_x, _) = FeeDistributor::get_lp_fees(&store, POOL2);
            assert!(pool2_lp_x == 2000u128, 24);
            
            ts::transfer(store, ADMIN);
        };
        ts::end(scenario);
    }

    /// Test 7: Auto-Compound Fees
    /// PRD Section 2.1.5: Optional auto-compounding
    #[test]
    fun test_auto_compound() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut store = FeeDistributor::initialize(ctx);
            
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                10_000u128, 10_000u128,
                0u128, 0u128,
                0u128, 0u128
            );
            
            // Auto-compound for 30% LP holder
            let (compound_x, compound_y) = FeeDistributor::auto_compound_lp_fees(
                &mut store,
                POOL1,
                3000u128,
                10_000u128
            );
            
            // Should receive 30% of fees
            assert!(compound_x == 3000u128, 25);
            assert!(compound_y == 3000u128, 26);
            
            // Remaining fees should be 70%
            let (remaining_x, remaining_y) = FeeDistributor::get_lp_fees(&store, POOL1);
            assert!(remaining_x == 7000u128, 27);
            assert!(remaining_y == 7000u128, 28);
            
            ts::transfer(store, ADMIN);
        };
        ts::end(scenario);
    }

    /// Test 8: Cannot Claim More Than Accrued
    #[test]
    #[expected_failure(abort_code = 301)] // EINSUFFICIENT_FEES
    fun test_cannot_overclaim() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut store = FeeDistributor::initialize(ctx);
            
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                1000u128, 1000u128,
                0u128, 0u128,
                0u128, 0u128
            );
            
            // Try to claim more than accrued (100% of 1000 = 1000, but we're claiming for larger share)
            let _ = FeeDistributor::claim_lp_fees(
                &mut store,
                POOL1,
                11_000u128,  // More LP than should exist
                10_000u128
            );
            
            ts::transfer(store, ADMIN);
        };
        ts::end(scenario);
    }

    /// Test 9: Zero LP Amount Edge Case
    #[test]
    fun test_zero_lp_claim() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut store = FeeDistributor::initialize(ctx);
            
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                1000u128, 1000u128,
                0u128, 0u128,
                0u128, 0u128
            );
            
            // Claim with zero LP
            let (claim_x, claim_y) = FeeDistributor::claim_lp_fees(
                &mut store,
                POOL1,
                0u128,
                10_000u128
            );
            
            // Should get zero fees
            assert!(claim_x == 0u128, 29);
            assert!(claim_y == 0u128, 30);
            
            ts::transfer(store, ADMIN);
        };
        ts::end(scenario);
    }

    /// Test 10: Cumulative Fee Accrual
    #[test]
    fun test_cumulative_accrual() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut store = FeeDistributor::initialize(ctx);
            
            // First accrual
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                500u128, 500u128,
                50u128, 50u128,
                5u128, 5u128
            );
            
            // Second accrual (should add to first)
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                300u128, 300u128,
                30u128, 30u128,
                3u128, 3u128
            );
            
            // Third accrual
            FeeDistributor::accrue_fees(
                &mut store,
                POOL1,
                CREATOR,
                200u128, 200u128,
                20u128, 20u128,
                2u128, 2u128
            );
            
            // Total should be sum of all accruals
            let (total_lp_x, total_lp_y) = FeeDistributor::get_lp_fees(&store, POOL1);
            assert!(total_lp_x == 1000u128, 31);
            assert!(total_lp_y == 1000u128, 32);
            
            let (total_proto_x, total_proto_y) = FeeDistributor::get_protocol_fees(&store, POOL1);
            assert!(total_proto_x == 100u128, 33);
            assert!(total_proto_y == 100u128, 34);
            
            let (total_creator_x, total_creator_y) = FeeDistributor::get_creator_fees(&store, POOL1);
            assert!(total_creator_x == 10u128, 35);
            assert!(total_creator_y == 10u128, 36);
            
            ts::transfer(store, ADMIN);
        };
        ts::end(scenario);
    }
}
