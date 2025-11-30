// ===============================
// COMPREHENSIVE SLIPPAGE PROTECTION TESTS
// Tests all slippage protection from PRD
// ===============================

#[test_only]
module 0xA11CE::comprehensive_slippage_tests {
    use sui::test_scenario::{Self as ts};
    use sui::clock::{Self, Clock};
    use 0xA11CE::SlippageProtection;

    const ADMIN: address = @0xADMIN;

    /// Test 1: MinOutput Validation
    /// PRD Section 2.1.6: minOutput validation
    #[test]
    fun test_min_output_success() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Output meets minimum
            SlippageProtection::check_min_output(1000u128, 900u128);
            SlippageProtection::check_min_output(1000u128, 1000u128); // Exact match
        };
        ts::end(scenario);
    }

    /// Test 2: MinOutput Failure
    #[test]
    #[expected_failure(abort_code = 1)] // E_INSUFFICIENT_OUTPUT
    fun test_min_output_failure() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Output below minimum (should fail)
            SlippageProtection::check_min_output(900u128, 1000u128);
        };
        ts::end(scenario);
    }

    /// Test 3: Deadline Enforcement - Success
    /// PRD Section 2.1.6: Deadline enforcement
    #[test]
    fun test_deadline_success() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Current time before deadline
            SlippageProtection::check_deadline(100u64, 200u64);
            SlippageProtection::check_deadline(100u64, 100u64); // Exact match
        };
        ts::end(scenario);
    }

    /// Test 4: Deadline Enforcement - Failure
    #[test]
    #[expected_failure(abort_code = 2)] // E_DEADLINE_EXCEEDED
    fun test_deadline_exceeded() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Current time after deadline (should fail)
            SlippageProtection::check_deadline(200u64, 100u64);
        };
        ts::end(scenario);
    }

    /// Test 5: Limit Price Check - Success
    /// PRD Section 2.1.6: Limit price checks
    #[test]
    fun test_limit_price_success() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Price within limit
            // amount_in=100, amount_out=95, max_price=110/100
            // 100 * 100 <= 110 * 95 => 10000 <= 10450 ✓
            SlippageProtection::check_limit_price(
                100u128,  // amount_in
                95u128,   // amount_out
                110u128,  // max_price_numer
                100u128   // max_price_denom
            );
        };
        ts::end(scenario);
    }

    /// Test 6: Limit Price Check - Failure
    #[test]
    #[expected_failure(abort_code = 3)] // E_INVALID_PRICE_LIMIT
    fun test_limit_price_exceeded() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Price exceeds limit
            // amount_in=100, amount_out=80, max_price=110/100
            // 100 * 100 <= 110 * 80 => 10000 <= 8800 ✗
            SlippageProtection::check_limit_price(
                100u128,
                80u128,
                110u128,
                100u128
            );
        };
        ts::end(scenario);
    }

    /// Test 7: Price Impact Calculation
    /// PRD Section 2.1.6: Real-time slippage calculation
    #[test]
    fun test_price_impact_calculation() {
        let mut scenario = ts::begin(ADMIN);
        {
            // No slippage
            let impact_0 = SlippageProtection::price_impact(1000u128, 1000u128);
            assert!(impact_0 == 0u128, 1);
            
            // 5% slippage: ideal=1000, actual=950
            let impact_5 = SlippageProtection::price_impact(1000u128, 950u128);
            assert!(impact_5 == 500u128, 2); // 500 bps = 5%
            
            // 10% slippage
            let impact_10 = SlippageProtection::price_impact(1000u128, 900u128);
            assert!(impact_10 == 1000u128, 3); // 1000 bps = 10%
            
            // 1% slippage
            let impact_1 = SlippageProtection::price_impact(10000u128, 9900u128);
            assert!(impact_1 == 100u128, 4); // 100 bps = 1%
        };
        ts::end(scenario);
    }

    /// Test 8: Expected Output Calculation
    #[test]
    fun test_expected_output_calculation() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Calculate expected output with 0.3% fee
            let expected = SlippageProtection::calculate_expected_output(
                1000u128,   // amount_in
                10_000u128, // reserve_in
                10_000u128, // reserve_out
                30u64       // fee_bps (0.3%)
            );
            
            // Manual calculation:
            // input_with_fee = 1000 * 9970 / 10000 = 997
            // output = (997 * 10000) / (10000 + 997) = 9970000 / 10997 ≈ 906
            assert!(expected > 900u128 && expected < 910u128, 5);
        };
        ts::end(scenario);
    }

    /// Test 9: High Slippage Scenario
    #[test]
    fun test_high_slippage_detection() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Large trade in small pool = high slippage
            let expected = SlippageProtection::calculate_expected_output(
                5000u128,   // amount_in (50% of reserve)
                10_000u128, // reserve_in
                10_000u128, // reserve_out
                30u64
            );
            
            let impact = SlippageProtection::price_impact(5000u128, expected);
            
            // Should have significant slippage
            assert!(impact > 100u128, 6); // More than 1%
        };
        ts::end(scenario);
    }

    /// Test 10: Low Slippage Scenario
    #[test]
    fun test_low_slippage_scenario() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Small trade in large pool = low slippage
            let expected = SlippageProtection::calculate_expected_output(
                100u128,      // amount_in (0.1% of reserve)
                100_000u128,  // reserve_in
                100_000u128,  // reserve_out
                30u64
            );
            
            let impact = SlippageProtection::price_impact(100u128, expected);
            
            // Should have minimal slippage
            assert!(impact < 10u128, 7); // Less than 0.1%
        };
        ts::end(scenario);
    }

    /// Test 11: Zero Reserve Edge Case
    #[test]
    fun test_zero_reserve_handling() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Should return 0 for zero reserves
            let output = SlippageProtection::calculate_expected_output(
                1000u128,
                0u128,      // zero reserve
                10_000u128,
                30u64
            );
            assert!(output == 0u128, 8);
            
            let output2 = SlippageProtection::calculate_expected_output(
                1000u128,
                10_000u128,
                0u128,      // zero reserve
                30u64
            );
            assert!(output2 == 0u128, 9);
        };
        ts::end(scenario);
    }

    /// Test 12: Limit Price with Different Ratios
    #[test]
    fun test_limit_price_various_ratios() {
        let mut scenario = ts::begin(ADMIN);
        {
            // Test 1:1 ratio
            SlippageProtection::check_limit_price(100u128, 100u128, 1u128, 1u128);
            
            // Test 2:1 ratio (2 input for 1 output)
            SlippageProtection::check_limit_price(200u128, 100u128, 2u128, 1u128);
            
            // Test 1:2 ratio (1 input for 2 output)
            SlippageProtection::check_limit_price(100u128, 200u128, 1u128, 2u128);
            
            // Test fractional ratio (1.5:1)
            SlippageProtection::check_limit_price(150u128, 100u128, 3u128, 2u128);
        };
        ts::end(scenario);
    }

    /// Test 13: Combined Protections Workflow
    #[test]
    fun test_combined_protections() {
        let mut scenario = ts::begin(ADMIN);
        {
            let amount_in = 1000u128;
            let reserve_in = 50_000u128;
            let reserve_out = 50_000u128;
            let fee_bps = 30u64;
            
            // Calculate expected output
            let expected_output = SlippageProtection::calculate_expected_output(
                amount_in,
                reserve_in,
                reserve_out,
                fee_bps
            );
            
            // Set 1% slippage tolerance
            let min_output = (expected_output * 99u128) / 100u128;
            
            // Check all protections
            SlippageProtection::check_min_output(expected_output, min_output);
            SlippageProtection::check_deadline(1000u64, 2000u64);
            SlippageProtection::check_limit_price(
                amount_in,
                expected_output,
                102u128, // 2% max price impact
                100u128
            );
            
            let impact = SlippageProtection::price_impact(expected_output, expected_output);
            assert!(impact == 0u128, 10);
        };
        ts::end(scenario);
    }

    /// Test 14: Extreme Slippage (90%)
    #[test]
    fun test_extreme_slippage() {
        let mut scenario = ts::begin(ADMIN);
        {
            let impact = SlippageProtection::price_impact(1000u128, 100u128);
            assert!(impact == 9000u128, 11); // 9000 bps = 90%
        };
        ts::end(scenario);
    }

    /// Test 15: Price Impact Edge Case - Zero Ideal Output
    #[test]
    fun test_price_impact_zero_ideal() {
        let mut scenario = ts::begin(ADMIN);
        {
            let impact = SlippageProtection::price_impact(0u128, 100u128);
            assert!(impact == 0u128, 12);
        };
        ts::end(scenario);
    }
}
