module amm::PoolFactory {
    use std::vector;
    use std::option::{Self, Option};
    use sui::object::{Self, UID};
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use sui::event;
    use amm::LiquidityPool;
    use amm::FeeDistributor;
    use amm::LPPositionNFT;

    /// PoolInfo - light registry entry for a created pool
    public struct PoolInfo has copy, drop, store {
        pool_id: u64,
        pool_addr: address,
        token_x: address,
        token_y: address,
        fee_bps: u64,
    }

    public struct Factory has key {
        id: UID,
        owner: address,
        pools: vector<PoolInfo>,
        next_pool_id: u64,
        // Deprecated: protocol fee accumulation now handled by FeeDistributor
        // Kept for backward compatibility; not used.
        protocol_fee_accum_x: u128,
        protocol_fee_accum_y: u128,
    }

    /// Event emitted when a pool is created
    public struct PoolCreated has copy, drop {
        pool_id: u64,
        pool_addr: address,
        token_x: address,
        token_y: address,
        fee_bps: u64,
    }

    const ENOT_OWNER: u64 = 1;
    const EPOOL_EXISTS: u64 = 2;
    const EINVALID_FEE: u64 = 3;
    const EPOOL_NOT_FOUND: u64 = 4;

    /// Event emitted when protocol fees are claimed via Factory
    public struct ProtocolFeesClaimed has copy, drop {
        pool_addr: address,
        amount_x: u128,
        amount_y: u128,
    }

    public fun initialize(ctx: &mut TxContext) {
        let factory = Factory {
            id: object::new(ctx),
            owner: tx_context::sender(ctx),
            pools: vector::empty<PoolInfo>(),
            next_pool_id: 1u64,
            protocol_fee_accum_x: 0u128,
            protocol_fee_accum_y: 0u128
        };
        transfer::transfer(factory, tx_context::sender(ctx));
    }

    public fun get_owner(factory: &Factory): address { factory.owner }

    /// Create a new liquidity pool
    public entry fun create_pool(
        factory: &mut Factory,
        token_x: address,
        token_y: address,
        fee_bps: u64,
        initial_x: u128,
        initial_y: u128,
        ctx: &mut TxContext
    ) {
        // Validate fee tier (0.05%, 0.3%, 1%)
        assert!(fee_bps == 5u64 || fee_bps == 30u64 || fee_bps == 100u64, EINVALID_FEE);
        // Ensure token_x != token_y
        assert!(token_x != token_y, 5);

        // Validate uniqueness (simple linear scan)
        let mut i = 0u64;
        let len = vector::length(&factory.pools);
        while (i < len) {
            let info = vector::borrow(&factory.pools, i);
            if (info.token_x == token_x && info.token_y == token_y && info.fee_bps == fee_bps) {
                abort EPOOL_EXISTS;
            };
            i = i + 1u64;
        };

        let id = factory.next_pool_id;
        factory.next_pool_id = factory.next_pool_id + 1u64;

        // Create a new LiquidityPool
        let mut pool_obj = LiquidityPool::new(token_x, token_y, fee_bps, ctx);

        // If initial liquidity provided, add it
        if (initial_x > 0u128 && initial_y > 0u128) {
            let _minted_lp = LiquidityPool::add_liquidity(&mut pool_obj, initial_x, initial_y);
        };

        let pool_addr = LiquidityPool::get_pool_id(&pool_obj);
        let info = PoolInfo {
            pool_id: id,
            pool_addr,
            token_x,
            token_y,
            fee_bps
        };
        vector::push_back(&mut factory.pools, info);

        // Emit event
        event::emit(PoolCreated {
            pool_id: id,
            pool_addr,
            token_x,
            token_y,
            fee_bps
        });

        LiquidityPool::transfer_pool(pool_obj, tx_context::sender(ctx));
    }

    /// Get pool info by token pair and fee
    public fun get_pool_info(
        factory: &Factory,
        token_x: address,
        token_y: address,
        fee_bps: u64
    ): Option<PoolInfo> {
        let mut i = 0u64;
        let len = vector::length(&factory.pools);
        while (i < len) {
            let info = vector::borrow(&factory.pools, i);
            if (info.token_x == token_x && info.token_y == token_y && info.fee_bps == fee_bps) {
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

    /// Claim protocol fees for a given pool through the Factory (owner-only)
    public entry fun claim_protocol_fees(
        factory: &Factory,
        fee_store: &mut FeeDistributor::FeeStore,
        pool_addr: address,
        ctx: &mut TxContext
    ) {
        assert!(tx_context::sender(ctx) == factory.owner, ENOT_OWNER);
        let (amount_x, amount_y) = FeeDistributor::claim_protocol_fees(fee_store, pool_addr);
        event::emit(ProtocolFeesClaimed { pool_addr, amount_x, amount_y });
    }
}
