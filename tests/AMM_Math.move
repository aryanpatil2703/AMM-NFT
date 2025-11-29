// ===============================
// UNIT TESTS — AMM MATH (CPMM)
// ===============================


module 0xAMM::liquidity_pool_tests {
    use std::vector;
    use std::debug;
    use 0xAMM::liquidity_pool;
    use 0xAMM::utils;


    #[test]
    fun test_initial_liquidity_mint() {
        let mut pool = liquidity_pool::new_for_test(1, @0x1, @0x2, 30);
        let minted = liquidity_pool::add_liquidity(&mut pool, @0xA, 1000u128, 1000u128);
        debug::assert(minted > 0u128, 100);
        debug::assert(pool.total_lp == minted, 101);
    }


    #[test]
    fun test_cpm_math_k_constant() {
        let mut pool = liquidity_pool::new_for_test(1, @0x1, @0x2, 30);
        liquidity_pool::add_liquidity(&mut pool, @0xA, 10000u128, 10000u128);


        let k_before = pool.reserve_x * pool.reserve_y;
        let _ = liquidity_pool::swap_x_for_y(&mut pool, 100u128, 1u128);
        let k_after = pool.reserve_x * pool.reserve_y;


        debug::assert(k_after >= k_before, 200); // k grows due to fee
    }


    #[test]
    fun test_fee_accrual_cpmm() {
        let mut pool = liquidity_pool::new_for_test(1, @0x1, @0x2, 30);
        liquidity_pool::add_liquidity(&mut pool, @0xA, 5000u128, 5000u128);
        liquidity_pool::swap_x_for_y(&mut pool, 1000u128, 1u128);
        debug::assert(pool.accrued_fee_x > 0u128, 300);
     }
}