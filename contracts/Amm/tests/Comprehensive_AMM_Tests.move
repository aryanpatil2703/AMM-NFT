// ===============================
// COMPREHENSIVE AMM MATH TESTS
// Tests all CPMM requirements from PRD
// ===============================

#[test_only]
module amm::comprehensive_amm_tests {
    use sui::test_scenario::{Self as ts};
    use sui::clock::{Self, Clock};
    use amm::LiquidityPool::{Self, Pool};
    use amm::utils;

    // Test constants
    const ADMIN: address = @0xA11CE;
    const LP1: address = @0xA11CE;
    const LP2: address = @0xA11CE;
    const TRADER: address = @0xA11CE;

    /// Test 1: Constant Product Invariant (x * y = k)
    /// PRD Section 5.1: Validate constant product invariants
    #[test]
    fun test_constant_product_invariant() {
        let mut scenario = ts::begin(ADMIN);
        let ctx = ts::ctx(&mut scenario);
        
        // Create pool with initial liquidity
        let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
        let _ = LiquidityPool::add_liquidity(&mut pool, 100_000u128, 100_000u128);
        
        let k_initial = {
            let (rx, ry) = LiquidityPool::get_reserves(&pool);
            rx * ry
        };
        
        // Execute multiple swaps
        let (_o1, _lf1, _pf1) = LiquidityPool::swap_x_for_y(&mut pool, 1_000u128, 1u128);
        let (_o2, _lf2, _pf2) = LiquidityPool::swap_y_for_x(&mut pool, 500u128, 1u128);
        let (_o3, _lf3, _pf3) = LiquidityPool::swap_x_for_y(&mut pool, 2_000u128, 1u128);
        
        let k_after = {
            let (rx, ry) = LiquidityPool::get_reserves(&pool);
            rx * ry
        };
        
        // K should grow due to fees (not strictly constant, but should increase)
        assert!(k_after >= k_initial, 1);
        
        LiquidityPool::transfer_pool(pool, ADMIN);
        ts::end(scenario);
    }

    /// Test 2: Fee Calculation Accuracy
    /// PRD Section 5.1: Fee calculation
    #[test]
    fun test_fee_calculation_precision() {
        let mut scenario = ts::begin(ADMIN);
        let ctx = ts::ctx(&mut scenario);
        
        let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx); // 0.3% fee
        let _ = LiquidityPool::add_liquidity(&mut pool, 1_000_000u128, 1_000_000u128);
        
        let amount_in = 10_000u128;
        let (output, lp_fee, protocol_fee) = LiquidityPool::swap_x_for_y(&mut pool, amount_in, 1u128);
        
        // Fee should be 0.3% of input = 30
        let total_fee = lp_fee + protocol_fee;
        let expected_fee = (amount_in * 30u128) / 10000u128; // 0.3%
        
        assert!(total_fee == expected_fee, 2);
        assert!(output > 0u128, 3);
        
        LiquidityPool::transfer_pool(pool, ADMIN);
        ts::end(scenario);
    }

    /// Test 3: Price Impact Calculation
    /// PRD Section 5.1: Price impact
    #[test]
    fun test_price_impact() {
        let mut scenario = ts::begin(ADMIN);
        let ctx = ts::ctx(&mut scenario);
        
        let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
        let _ = LiquidityPool::add_liquidity(&mut pool, 100_000u128, 100_000u128);
        
        // Small swap - low impact
        let (small_output, _slp_fee1, _prot_fee1) = LiquidityPool::swap_x_for_y(&mut pool, 100u128, 1u128);
        
        // Reset pool
        let mut pool2 = LiquidityPool::new(@0x1, @0x2, 30, ctx);
        let _ = LiquidityPool::add_liquidity(&mut pool2, 100_000u128, 100_000u128);
        
        // Large swap - high impact (proportionally worse rate)
        let (large_output, _slp_fee2, _prot_fee2) = LiquidityPool::swap_x_for_y(&mut pool2, 10_000u128, 1u128);
        
        // Large swap should have worse rate per unit
        let small_rate = small_output * 100u128 / 100u128; // output per 100 input
        let large_rate = large_output / 100u128; // output per 100 input
        
        assert!(small_rate > large_rate, 4); // Better rate for small swaps
        
        LiquidityPool::transfer_pool(pool, ADMIN);
        LiquidityPool::transfer_pool(pool2, ADMIN);
        ts::end(scenario);
    }

    /// Test 4: Extreme Values (Edge Cases)
    /// PRD Section 5.1: Extreme values
    #[test]
    fun test_extreme_values_large_liquidity() {
        let mut scenario = ts::begin(ADMIN);
        let ctx = ts::ctx(&mut scenario);
        
        let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
        
        // Add extremely large liquidity
        let large_amount = 1_000_000_000_000u128; // 1 trillion
        let lp_minted = LiquidityPool::add_liquidity(&mut pool, large_amount, large_amount);
        
        assert!(lp_minted > 0u128, 5);
        
        let (rx, ry) = LiquidityPool::get_reserves(&pool);
        assert!(rx == large_amount, 6);
        assert!(ry == large_amount, 7);
        
        LiquidityPool::transfer_pool(pool, ADMIN);
        ts::end(scenario);
    }

    /// Test 5: Swap Formula Validation
    /// PRD Section 3.2.3: output = (input_with_fee * reserve_out) / (reserve_in + input_with_fee)
    #[test]
    fun test_swap_formula_accuracy() {
        let mut scenario = ts::begin(ADMIN);
        let ctx = ts::ctx(&mut scenario);
        
        let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
        let _ = LiquidityPool::add_liquidity(&mut pool, 10_000u128, 20_000u128);
        
        let amount_in = 1_000u128;
        let (reserve_x, reserve_y) = LiquidityPool::get_reserves(&pool);
        
        // Calculate expected output manually
        let fee_numer = 10000u128 - 30u128; // 99.7%
        let input_with_fee = (amount_in * fee_numer) / 10000u128;
        let expected_output = (input_with_fee * reserve_y) / (reserve_x + input_with_fee);
        
        let (actual_output, _, _) = LiquidityPool::swap_x_for_y(&mut pool, amount_in, 1u128);
        
        assert!(actual_output == expected_output, 8);
        
        LiquidityPool::transfer_pool(pool, ADMIN);
        ts::end(scenario);
    }

    /// Test 6: Multiple Sequential Swaps
    #[test]
    fun test_sequential_swaps_maintain_k() {
        let mut scenario = ts::begin(ADMIN);
        let ctx = ts::ctx(&mut scenario);
        
        let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
        let _ = LiquidityPool::add_liquidity(&mut pool, 50_000u128, 50_000u128);
        
        let mut i = 0;
        while (i < 10) {
            let (rx_before, ry_before) = LiquidityPool::get_reserves(&pool);
            let k_before = rx_before * ry_before;
            
            if (i % 2 == 0) {
                let (_out_a, _lp_fee_a, _prot_fee_a) = LiquidityPool::swap_x_for_y(&mut pool, 100u128, 1u128);
            } else {
                let (_out_b, _lp_fee_b, _prot_fee_b) = LiquidityPool::swap_y_for_x(&mut pool, 100u128, 1u128);
            };
            
            let (rx_after, ry_after) = LiquidityPool::get_reserves(&pool);
            let k_after = rx_after * ry_after;
            
            // K should never decrease
            assert!(k_after >= k_before, 9);
            
            i = i + 1;
        };
        
        LiquidityPool::transfer_pool(pool, ADMIN);
        ts::end(scenario);
    }

    /// Test 7: Add Liquidity Ratio Validation
    /// PRD Section 3.2.2: Validate ±0.5% deviation
    #[test]
    #[expected_failure(abort_code = 3)] // EINVALID_RATIO
    fun test_add_liquidity_ratio_enforcement() {
        let mut scenario = ts::begin(ADMIN);
        let ctx = ts::ctx(&mut scenario);
        
        let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
        let _ = LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
        
        // Try to add with wrong ratio (should fail)
        // Required: 10_000 Y for 10_000 X, but providing 8_000 Y (20% off)
        let _ = LiquidityPool::add_liquidity(&mut pool, 10_000u128, 8_000u128);
        
        LiquidityPool::transfer_pool(pool, ADMIN);
        ts::end(scenario);
    }

    /// Test 8: LP Token Minting Formula
    /// PRD Section 3.2.2: lp = (amountA * totalSupply) / reserveA
    #[test]
    fun test_lp_token_minting_formula() {
        let mut scenario = ts::begin(ADMIN);
        let ctx = ts::ctx(&mut scenario);
        
        let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
        let initial_lp = LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
        
        let (reserve_x, _) = LiquidityPool::get_reserves(&pool);
        let total_supply = LiquidityPool::get_total_lp(&pool);
        
        // Add more liquidity
        let amount_x = 5_000u128;
        let expected_lp = utils::mul_div_u128(amount_x, total_supply, reserve_x);
        let actual_lp = LiquidityPool::add_liquidity(&mut pool, amount_x, 5_000u128);
        
        assert!(actual_lp == expected_lp, 10);
        
        LiquidityPool::transfer_pool(pool, ADMIN);
        ts::end(scenario);
    }

    /// Test 9: Remove Liquidity Formula
    /// PRD Section 3.2.5: amountA = (lp * reserveA) / totalSupply
    #[test]
    fun test_remove_liquidity_formula() {
        let mut scenario = ts::begin(ADMIN);
        let ctx = ts::ctx(&mut scenario);
        
        let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
        let lp_tokens = LiquidityPool::add_liquidity(&mut pool, 20_000u128, 20_000u128);
        
        let lp_to_remove = lp_tokens / 2u128; // Remove 50%
        
        let (reserve_x, reserve_y) = LiquidityPool::get_reserves(&pool);
        let total_lp = LiquidityPool::get_total_lp(&pool);
        
        let expected_x = utils::mul_div_u128(lp_to_remove, reserve_x, total_lp);
        let expected_y = utils::mul_div_u128(lp_to_remove, reserve_y, total_lp);
        
        let (actual_x, actual_y) = LiquidityPool::remove_liquidity(&mut pool, lp_to_remove);
        
        assert!(actual_x == expected_x, 11);
        assert!(actual_y == expected_y, 12);
        
        LiquidityPool::transfer_pool(pool, ADMIN);
        ts::end(scenario);
    }

    /// Test 10: Zero Liquidity Protection
    #[test]
    #[expected_failure(abort_code = 1)] // EZERO_LP_SUPPLY
    fun test_remove_from_empty_pool() {
        let mut scenario = ts::begin(ADMIN);
        let ctx = ts::ctx(&mut scenario);
        
        let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
        
        // Try to remove from empty pool
        let (_rx, _ry) = LiquidityPool::remove_liquidity(&mut pool, 100u128);
        
        LiquidityPool::transfer_pool(pool, ADMIN);
        ts::end(scenario);
    }
}
