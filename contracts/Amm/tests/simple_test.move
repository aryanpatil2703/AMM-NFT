#[test_only]
module amm::simple_test {
    use sui::test_scenario::{Self as ts};
    use amm::LiquidityPool;

    const ADMIN: address = @0xAD;

    #[test]
    fun test_pool_creation() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            // Verify pool created
            let (rx, ry) = LiquidityPool::get_reserves(&pool);
            assert!(rx == 0u128 && ry == 0u128, 0);
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_add_liquidity() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            // Add liquidity
            let lp = LiquidityPool::add_liquidity(&mut pool, 1000u128, 2000u128);
            assert!(lp > 0u128, 0);
            
            // Verify reserves
            let (rx, ry) = LiquidityPool::get_reserves(&pool);
            assert!(rx == 1000u128 && ry == 2000u128, 1);
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }

    #[test]
    fun test_swap() {
        let mut scenario = ts::begin(ADMIN);
        {
            let ctx = ts::ctx(&mut scenario);
            let mut pool = LiquidityPool::new(@0x1, @0x2, 30, ctx);
            
            // Setup
            let _ = LiquidityPool::add_liquidity(&mut pool, 10_000u128, 10_000u128);
            
            // Swap
            let (out, fee, _) = LiquidityPool::swap_x_for_y(&mut pool, 100u128, 90u128);
            assert!(out >= 90u128, 0);
            assert!(fee > 0u128, 1);
            
            sui::test_utils::destroy(pool);
        };
        ts::end(scenario);
    }
}
