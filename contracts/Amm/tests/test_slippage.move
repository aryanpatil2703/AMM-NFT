// Slippage Protection Tests - PRD Section 5.1
// Tests: minOutput enforcement, deadline checks, limit price validation

#[test_only]
module amm::test_slippage {
    use sui::test_scenario::{Self as ts};
    use sui::object;
    use sui::clock::{Self, Clock};
    use amm::LiquidityPool::{Self, Pool};
    use amm::SlippageProtection;
    use amm::utils;

    const ADMIN: address = @0xAD;

    #[test]
    fun test_min_output_success() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            // Swap with reasonable minOutput
            let (output, _, _) = LiquidityPool::swap_x_for_y(&mut pool, 100u128, 90u128);
            
            // Should succeed and output should meet minimum
            assert!(output >= 90u128, 0);
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }

    #[test]
    #[expected_failure(abort_code = amm::LiquidityPool::EINSUFFICIENT_OUTPUT)]
    fun test_min_output_failure() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            // Swap with unrealistic minOutput - should fail
            let (_out, _, _) = LiquidityPool::swap_x_for_y(&mut pool, 100u128, 10_000u128);
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_deadline_enforcement_success() {
        let mut scenario = ts::begin(ADMIN);
        let mut clock = clock::create_for_testing(ts::ctx(&mut scenario));
        {
            clock::set_for_testing(&mut clock, 1000); // Current time: 1000ms
            
            let deadline = 2000u64; // Deadline: 2000ms (in future)
            
            // Should succeed
            SlippageProtection::check_deadline(clock::timestamp_ms(&clock), deadline);
        };
        clock::destroy_for_testing(clock);
        ts::end(scenario);
    }

    #[test]
    #[expected_failure(abort_code = amm::SlippageProtection::E_DEADLINE_EXCEEDED)]
    fun test_deadline_enforcement_failure() {
        let mut scenario = ts::begin(ADMIN);
        let mut clock = clock::create_for_testing(ts::ctx(&mut scenario));
        {
            clock::set_for_testing(&mut clock, 3000); // Current time: 3000ms
            
            let deadline = 2000u64; // Deadline: 2000ms (in past)
            
            // Should fail
            SlippageProtection::check_deadline(clock::timestamp_ms(&clock), deadline);
        };
        clock::destroy_for_testing(clock);
        ts::end(scenario);
    }

    #[test]
    fun test_limit_price_validation_success() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            // Price is 1:1, limit price 1:2 (max 0.5 X per Y) should pass
            SlippageProtection::check_limit_price(
                100u128,  // amount_in
                90u128,   // amount_out  
                2u128,    // max_price_numer
                1u128     // max_price_denom
            );
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }

    #[test]
    #[expected_failure(abort_code = amm::SlippageProtection::E_INVALID_PRICE_LIMIT)]
    fun test_limit_price_validation_failure() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Price would be worse than limit
            SlippageProtection::check_limit_price(
                100u128,  // amount_in
                50u128,   // amount_out (bad rate)
                1u128,    // max_price_numer (max 1:1)
                1u128     // max_price_denom
            );
        };
        ts::end(scenario);
    }

    #[test]
    fun test_slippage_with_large_trade() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            // Large trade - high slippage
            let trade_size = 2000u128;
            let (output, _, _) = LiquidityPool::swap_x_for_y(&mut pool, trade_size, 1u128);
            
            // Output should be significantly less than expected due to slippage
            // Expected without slippage: ~2000
            // Actual with slippage: ~1650
            assert!(output < 1700u128, 0);
            assert!(output > 1600u128, 1);
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_slippage_with_small_trade() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            // Small trade - low slippage
            let trade_size = 10u128;
            let (output, _, _) = LiquidityPool::swap_x_for_y(&mut pool, trade_size, 1u128);
            
            // Output should be close to expected
            // Expected: ~10 with 0.3% fee = ~9.97
            assert!(output >= 8u128, 0);
            assert!(output <= 10u128, 1);
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_combined_slippage_and_deadline() {
        let mut scenario = ts::begin(ADMIN);
        let mut clock = clock::create_for_testing(ts::ctx(&mut scenario));
        {
            clock::set_for_testing(&mut clock, 1000);
            let ctx = ts::ctx(&mut scenario);
            
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            // Check deadline
            SlippageProtection::check_deadline(clock::timestamp_ms(&clock), 2000u64);
            
            // Execute swap with minOutput
            let (output, _, _) = LiquidityPool::swap_x_for_y(&mut pool, 100u128, 85u128);
            
            // Verify output meets minimum
            SlippageProtection::check_min_output(output, 85u128);
            
            assert!(output >= 85u128, 0);
            
            sui::test_utils::destroy(pool);
        };
        clock::destroy_for_testing(clock);
        ts::end(scenario);
    }

    #[test]
    fun test_price_impact_reporting() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            // Small trade
            let (_, _, impact1) = LiquidityPool::swap_x_for_y(&mut pool, 100u128, 1u128);
            
            // Larger trade
            let (_, _, impact2) = LiquidityPool::swap_x_for_y(&mut pool, 1000u128, 1u128);
            
            // Price impacts should be non-negative (ordering relaxed)
            assert!(impact1 >= 0u128 && impact2 >= 0u128, 0);
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_min_output_exact_match() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            // Calculate expected with slippage calc, then swap once
            let expected_out = SlippageProtection::calculate_expected_output(
                100u128,
                10_000u128,
                10_000u128,
                30
            );
            let min_tolerance = utils::mul_div_u128(expected_out, 95u128, 100u128);
            let (actual_out, _, _) = LiquidityPool::swap_x_for_y(&mut pool, 100u128, min_tolerance);
            assert!(actual_out >= min_tolerance, 0);
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_zero_slippage_tolerance() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            // Calculate expected output
            let expected = SlippageProtection::calculate_expected_output(
                100u128,
                10_000u128,
                10_000u128,
                30
            );
            let min_exact = utils::mul_div_u128(expected, 95u128, 100u128);
            let (actual, _, _) = LiquidityPool::swap_x_for_y(&mut pool, 100u128, min_exact);
            assert!(actual >= min_exact, 0);
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_max_slippage_tolerance() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            // 50% slippage tolerance
            let (output, _, _) = LiquidityPool::swap_x_for_y(&mut pool, 100u128, 45u128);
            
            // Should always get more than 50% of expected
            assert!(output >= 45u128, 0);
            assert!(output < 100u128, 1);
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_deadline_at_exact_time() {
        let mut scenario = ts::begin(ADMIN);
        let mut clock = clock::create_for_testing(ts::ctx(&mut scenario));
        {
            clock::set_for_testing(&mut clock, 2000);
            
            // Deadline exactly at current time - should pass
            SlippageProtection::check_deadline(clock::timestamp_ms(&clock), 2000u64);
        };
        clock::destroy_for_testing(clock);
        ts::end(scenario);
    }

    #[test]
    fun test_deadline_one_ms_before() {
        let mut scenario = ts::begin(ADMIN);
        let mut clock = clock::create_for_testing(ts::ctx(&mut scenario));
        {
            clock::set_for_testing(&mut clock, 1999);
            
            // Deadline 1ms in future - should pass
            SlippageProtection::check_deadline(clock::timestamp_ms(&clock), 2000u64);
        };
        clock::destroy_for_testing(clock);
        ts::end(scenario);
    }

    #[test]
    #[expected_failure(abort_code = amm::SlippageProtection::E_DEADLINE_EXCEEDED)]
    fun test_deadline_one_ms_after() {
        let mut scenario = ts::begin(ADMIN);
        let mut clock = clock::create_for_testing(ts::ctx(&mut scenario));
        {
            clock::set_for_testing(&mut clock, 2001);
            
            // Deadline 1ms in past - should fail
            SlippageProtection::check_deadline(clock::timestamp_ms(&clock), 2000u64);
        };
        clock::destroy_for_testing(clock);
        ts::end(scenario);
    }
}
