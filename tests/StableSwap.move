// ===============================
// UNIT TESTS — StableSwap
// ===============================

module 0xAMM::stable_swap_pool_tests {
    use std::debug;
    use 0xAMM::stable_swap_pool;

    #[test]
    fun test_stableswap_initial_liquidity() {
        let mut pool = stable_swap_pool::new_for_test(1, @0xUSDC, @0xUSDT, 100u128, 5);
        let minted = stable_swap_pool::add_liquidity(&mut pool, @0xA, 1000000u128, 1000000u128);
        debug::assert(minted > 0u128, 100);
    }

    #[test]
    fun test_low_slippage_small_swap() {
        let mut pool = stable_swap_pool::new_for_test(1, @0xUSDC, @0xUSDT, 200u128, 5);
        stable_swap_pool::add_liquidity(&mut pool, @0xA, 1_000_000u128, 1_000_000u128);

        let dy = stable_swap_pool::swap_x_for_y(&mut pool, 1000u128, 1u128);

        debug::assert(dy >= 995u128, 101); // ~0.5% max slippage
    }

    #[test]
    fun test_stableswap_invariant_holds() {
        let mut pool = stable_swap_pool::new_for_test(1, @0xUSDC, @0xUSDT, 200u128, 5);
        stable_swap_pool::add_liquidity(&mut pool, @0xA, 500_000u128, 500_000u128);

        let D_before = stable_swap_pool::get_D_for_test(&pool);
        let _ = stable_swap_pool::swap_x_for_y(&mut pool, 20_000u128, 1u128);
        let D_after = stable_swap_pool::get_D_for_test(&pool);

        debug::assert(D_after >= D_before, 300);
    }
}
