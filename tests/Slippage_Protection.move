// ===============================
// UNIT TESTS — Slippage Protection
// ===============================

module 0xAMM::slippage_protection_tests {
    use std::debug;
    use 0xAMM::slippage_protection;

    #[test]
    fun test_min_output_fail() {
        let ok = slippage_protection::enforce_min_output_for_test(50u128, 100u128);
        debug::assert(!ok, 100);
    }

    #[test]
    fun test_min_output_pass() {
        let ok = slippage_protection::enforce_min_output_for_test(120u128, 100u128);
        debug::assert(ok, 101);
    }
}
