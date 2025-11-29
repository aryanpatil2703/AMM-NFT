// ===============================
// UNIT TESTS — Slippage Protection
// ===============================

module amm::slippage_protection_tests {
    use amm::SlippageProtection;

    #[test]
    #[expected_failure(abort_code = SlippageProtection::E_INSUFFICIENT_OUTPUT)]
    fun test_min_output_fail() {
        SlippageProtection::check_min_output(50u128, 100u128);
    }

    #[test]
    #[expected_failure(abort_code = SlippageProtection::E_INSUFFICIENT_OUTPUT)]
    fun test_min_output_should_fail() {
        SlippageProtection::check_min_output(50u128, 100u128);
    }

    #[test]
    fun test_min_output_pass() {
        SlippageProtection::check_min_output(120u128, 100u128);
        // Should not abort
    }
}
