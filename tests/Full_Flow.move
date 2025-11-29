// ===============================
// INTEGRATION TESTS — Full Flow
// ===============================

module 0xAMM::amm_integration_tests {
    use std::debug;
    use 0xAMM::pool_factory;
    use 0xAMM::liquidity_pool;
    use 0xAMM::lp_position_nft;
    use 0xAMM::fee_distributor;

    #[test]
    fun test_full_flow_create_add_swap_claim_withdraw() {
        // 1. create pool
        let mut factory = pool_factory::init_for_test(@0xADMIN);
        let pool = pool_factory::create_pool_for_test(&mut factory, @0xCOINX, @0xCOINY, 30);

        // 2. add liquidity
        let lp_tokens = liquidity_pool::add_liquidity(&mut pool, @0xLP1, 10_000u128, 10_000u128);
        let nft_id = lp_position_nft::mint_for_test(@0xLP1, lp_tokens);

        // 3. swap
        let output = liquidity_pool::swap_x_for_y(&mut pool, 1000u128, 1u128);
        debug::assert(output > 0u128, 100);

        // 4. accrue fees
        let mut distributor = fee_distributor::init_for_test();
        fee_distributor::accrue_fees_for_test(&mut distributor, pool.id, 500u128, 200u128);

        // 5. claim
        let (x,y) = fee_distributor::claim_fees_for_test(&mut distributor, pool.id, lp_tokens, pool.total_lp);
        debug::assert(x > 0u128, 200);
        debug::assert(y > 0u128, 201);

        // 6. withdraw liquidity
        let (ax, ay) = liquidity_pool::remove_liquidity(&mut pool, lp_tokens);
        debug::assert(ax > 0u128, 300);
        debug::assert(ay > 0u128, 301);
    }
}
