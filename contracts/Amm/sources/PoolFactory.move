#[allow(deprecated_usage)]
module amm::PoolFactory {
    use std::option::{Self, Option};
    use sui::object::{Self, UID};
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use sui::event;
    use sui::table::{Self, Table};
    use std::type_name::{Self, TypeName};
    use std::ascii::{Self, String};
    use sui::coin::{Self, Coin};
    
    use amm::LiquidityPool;
    use amm::StableSwapPool;

    /// PoolInfo - light registry entry for a created pool
    public struct PoolInfo has copy, drop, store {
        pool_id: u64,
        pool_addr: address,
        token_x: String, // Storing type name as string
        token_y: String,
        fee_bps: u64,
    }

    public struct Factory has key {
        id: UID,
        owner: address,
        pools: vector<PoolInfo>,
        next_pool_id: u64,
    }

    /// Event emitted when a pool is created
    public struct PoolCreated has copy, drop {
        pool_id: u64,
        pool_addr: address,
        token_x: String,
        token_y: String,
        fee_bps: u64,
    }

    const ENOT_OWNER: u64 = 1;
    const EPOOL_EXISTS: u64 = 2;
    const EINVALID_FEE: u64 = 3;
    const EPOOL_NOT_FOUND: u64 = 4;
    const EINVALID_ORDER: u64 = 5;

    /// Event emitted when protocol fees are claimed via Factory
    public struct ProtocolFeesClaimed has copy, drop {
        pool_addr: address,
        amount_x: u128,
        amount_y: u128,
    }

    fun init(ctx: &mut TxContext) {
        let factory = Factory {
            id: object::new(ctx),
            owner: tx_context::sender(ctx),
            pools: vector::empty<PoolInfo>(),
            next_pool_id: 1u64,
        };
        // Share the factory so anyone can create pools
        transfer::share_object(factory);
    }

    #[test_only]
    public fun initialize(ctx: &mut TxContext) {
        init(ctx)
    }

    public fun get_owner(factory: &Factory): address { factory.owner }

    /// Create a new liquidity pool
    public entry fun create_pool<X, Y>(
        factory: &mut Factory,
        fee_bps: u64,
        coin_x: Coin<X>, // Initial liquidity (can be zero value if we support empty pools, but let's require > 0 for now or handle it)
        coin_y: Coin<Y>,
        ctx: &mut TxContext
    ) {
        // Validate fee tier (0.05%, 0.3%, 1%)
        assert!(fee_bps == 5u64 || fee_bps == 30u64 || fee_bps == 100u64, EINVALID_FEE);
        
        // Get type names
        let type_x = type_name::get<X>();
        let type_y = type_name::get<Y>();
        let str_x = type_name::into_string(type_x);
        let str_y = type_name::into_string(type_y);

        // Ensure consistent ordering or just check uniqueness regardless of order?
        // Usually we enforce X < Y to avoid duplicate pools (X/Y and Y/X).
        // But Move types are hard to compare lexicographically on chain efficiently.
        // For now, we'll just check if (X, Y, fee) exists.
        // Ideally frontend sorts them.
        
        // Validate uniqueness
        let mut i = 0u64;
        let len = vector::length(&factory.pools);
        while (i < len) {
            let info = vector::borrow(&factory.pools, i);
            if (info.token_x == str_x && info.token_y == str_y && info.fee_bps == fee_bps) {
                abort EPOOL_EXISTS;
            };
            i = i + 1u64;
        };

        let id = factory.next_pool_id;
        factory.next_pool_id = factory.next_pool_id + 1u64;

        // Create a new LiquidityPool
        let mut pool_obj = LiquidityPool::new<X, Y>(fee_bps, ctx);

        // Add initial liquidity
        // We assume the user passed coins. If they passed zero value coins, it's an empty pool.
        // LiquidityPool::add_liquidity handles minting.
        let _minted_lp = LiquidityPool::add_liquidity(&mut pool_obj, coin_x, coin_y);

        let pool_addr = LiquidityPool::get_pool_id(&pool_obj);
        let info = PoolInfo {
            pool_id: id,
            pool_addr,
            token_x: str_x,
            token_y: str_y,
            fee_bps
        };
        vector::push_back(&mut factory.pools, info);

        // Emit event
        event::emit(PoolCreated {
            pool_id: id,
            pool_addr,
            token_x: str_x,
            token_y: str_y,
            fee_bps
        });

        // Share the pool so it is public
        LiquidityPool::share_pool(pool_obj);
    }

    /// Get pool info by token pair and fee
    public fun get_pool_info<X, Y>(
        factory: &Factory,
        fee_bps: u64
    ): Option<PoolInfo> {
        let type_x = type_name::get<X>();
        let type_y = type_name::get<Y>();
        let str_x = type_name::into_string(type_x);
        let str_y = type_name::into_string(type_y);

        let mut i = 0u64;
        let len = vector::length(&factory.pools);
        while (i < len) {
            let info = vector::borrow(&factory.pools, i);
            if (info.token_x == str_x && info.token_y == str_y && info.fee_bps == fee_bps) {
                return option::some(*info)
            };
            i = i + 1u64;
        };
        option::none<PoolInfo>()
    }

    /// Get pool info by pool_id
    public fun get_pool_info_by_id(factory: &Factory, pool_id: u64): Option<PoolInfo> {
        let mut i = 0u64;
        let len = vector::length(&factory.pools);
        while (i < len) {
            let info = vector::borrow(&factory.pools, i);
            if (info.pool_id == pool_id) {
                return option::some(*info)
            };
            i = i + 1u64;
        };
        option::none<PoolInfo>()
    }

    /// Get all pools (for discovery)
    public fun get_all_pools(factory: &Factory): vector<PoolInfo> {
        *&factory.pools
    }

    /// Get pool count
    public fun get_pool_count(factory: &Factory): u64 {
        vector::length(&factory.pools)
    }
}
