module amm::FeeDistributor {
    use std::vector;
    use sui::object::{Self, UID};
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use amm::utils;

    // Pool-level fee bookkeeping (now includes creator fees)
    public struct PoolFees has copy, drop, store {
        pool_id: address,
        lp_accrued_x: u128,
        lp_accrued_y: u128,
        protocol_accrued_x: u128,
        protocol_accrued_y: u128,
        creator_accrued_x: u128,   // newly added
        creator_accrued_y: u128,   // newly added
    }

    // Global fee store shared across transactions (needs 'store' ability to be shared)
    public struct FeeStore has key, store {
        id: UID,
        pools: vector<PoolFees>,
    }

    const EPOOL_NOT_FOUND: u64 = 300;
    const EINSUFFICIENT_FEES: u64 = 301;

    /// Initialize FeeStore and give it to tx sender
    public fun initialize(ctx: &mut TxContext) {
        let store = FeeStore {
            id: object::new(ctx),
            pools: vector::empty<PoolFees>()
        };
        transfer::public_share_object(store);
    }

    /*
      New signature — matches calls in LiquidityPool / StableSwapPool:

      accrue_fees(
        store,
        pool_id,
        creator,           // pool creator address (for creator reward)
        lp_fee_x, lp_fee_y,
        protocol_fee_x, protocol_fee_y,
        creator_fee_x, creator_fee_y
      )

      All fees are separate for X and Y tokens. Caller (pool) computes the amounts.
    */
    public entry fun accrue_fees(
        store: &mut FeeStore,
        pool_id: address,
        _creator: address,
        lp_fee_x: u128,
        lp_fee_y: u128,
        protocol_fee_x: u128,
        protocol_fee_y: u128,
        creator_fee_x: u128,
        creator_fee_y: u128
    ) {
        let idx = find_or_create_pool(&mut store.pools, pool_id);
        let pf = vector::borrow_mut(&mut store.pools, idx);
        pf.lp_accrued_x = pf.lp_accrued_x + lp_fee_x;
        pf.lp_accrued_y = pf.lp_accrued_y + lp_fee_y;
        pf.protocol_accrued_x = pf.protocol_accrued_x + protocol_fee_x;
        pf.protocol_accrued_y = pf.protocol_accrued_y + protocol_fee_y;
        pf.creator_accrued_x = pf.creator_accrued_x + creator_fee_x;
        pf.creator_accrued_y = pf.creator_accrued_y + creator_fee_y;
    }

    /// Claim LP fees for a position. Returns (claimable_x, claimable_y)
    public fun claim_lp_fees(
        store: &mut FeeStore,
        pool_id: address,
        lp_amount: u128,
        total_supply: u128
    ): (u128, u128) {
        let idx = find_pool_index(&store.pools, pool_id);
        assert!(idx < vector::length(&store.pools), EPOOL_NOT_FOUND);
        let pf = vector::borrow_mut(&mut store.pools, idx);

        if (total_supply == 0u128 || lp_amount == 0u128) {
            return (0u128, 0u128)
        };

        let claim_x = utils::mul_div_u128(pf.lp_accrued_x, lp_amount, total_supply);
        let claim_y = utils::mul_div_u128(pf.lp_accrued_y, lp_amount, total_supply);

        assert!(pf.lp_accrued_x >= claim_x && pf.lp_accrued_y >= claim_y, EINSUFFICIENT_FEES);

        pf.lp_accrued_x = pf.lp_accrued_x - claim_x;
        pf.lp_accrued_y = pf.lp_accrued_y - claim_y;

        (claim_x, claim_y)
    }

    /// Claim protocol fees (intended for protocol treasury / factory owner)
    public fun claim_protocol_fees(store: &mut FeeStore, pool_id: address): (u128, u128) {
        let idx = find_pool_index(&store.pools, pool_id);
        assert!(idx < vector::length(&store.pools), EPOOL_NOT_FOUND);
        let pf = vector::borrow_mut(&mut store.pools, idx);
        let amount_x = pf.protocol_accrued_x;
        let amount_y = pf.protocol_accrued_y;
        pf.protocol_accrued_x = 0u128;
        pf.protocol_accrued_y = 0u128;
        (amount_x, amount_y)
    }

    /// Claim creator fees for pool creators
    public fun claim_creator_fees(store: &mut FeeStore, pool_id: address): (u128, u128) {
        let idx = find_pool_index(&store.pools, pool_id);
        assert!(idx < vector::length(&store.pools), EPOOL_NOT_FOUND);
        let pf = vector::borrow_mut(&mut store.pools, idx);
        let amount_x = pf.creator_accrued_x;
        let amount_y = pf.creator_accrued_y;
        pf.creator_accrued_x = 0u128;
        pf.creator_accrued_y = 0u128;
        (amount_x, amount_y)
    }

    /// Get accrued LP fees for visibility
    public fun get_lp_fees(store: &FeeStore, pool_id: address): (u128, u128) {
        let idx = find_pool_index(&store.pools, pool_id);
        if (idx < vector::length(&store.pools)) {
            let pf = vector::borrow(&store.pools, idx);
            (pf.lp_accrued_x, pf.lp_accrued_y)
        } else {
            (0u128, 0u128)
        }
    }

    /// Get accrued protocol fees for visibility
    public fun get_protocol_fees(store: &FeeStore, pool_id: address): (u128, u128) {
        let idx = find_pool_index(&store.pools, pool_id);
        if (idx < vector::length(&store.pools)) {
            let pf = vector::borrow(&store.pools, idx);
            (pf.protocol_accrued_x, pf.protocol_accrued_y)
        } else {
            (0u128, 0u128)
        }
    }

    /// Get accrued creator fees for visibility
    public fun get_creator_fees(store: &FeeStore, pool_id: address): (u128, u128) {
        let idx = find_pool_index(&store.pools, pool_id);
        if (idx < vector::length(&store.pools)) {
            let pf = vector::borrow(&store.pools, idx);
            (pf.creator_accrued_x, pf.creator_accrued_y)
        } else {
            (0u128, 0u128)
        }
    }

    /// Auto-compound LP fees: claim fees and return them to be reinvested into the pool
    /// This allows LPs to automatically compound their returns without manual claiming
    /// Returns (fee_x, fee_y) which should be added back to the pool as liquidity
    public fun auto_compound_lp_fees(
        store: &mut FeeStore,
        pool_id: address,
        lp_amount: u128,
        total_supply: u128
    ): (u128, u128) {
        // Same logic as claim_lp_fees, but intended for immediate reinvestment
        let idx = find_pool_index(&store.pools, pool_id);
        assert!(idx < vector::length(&store.pools), EPOOL_NOT_FOUND);
        let pf = vector::borrow_mut(&mut store.pools, idx);

        if (total_supply == 0u128 || lp_amount == 0u128) {
            return (0u128, 0u128)
        };

        let compound_x = utils::mul_div_u128(pf.lp_accrued_x, lp_amount, total_supply);
        let compound_y = utils::mul_div_u128(pf.lp_accrued_y, lp_amount, total_supply);

        assert!(pf.lp_accrued_x >= compound_x && pf.lp_accrued_y >= compound_y, EINSUFFICIENT_FEES);

        pf.lp_accrued_x = pf.lp_accrued_x - compound_x;
        pf.lp_accrued_y = pf.lp_accrued_y - compound_y;

        (compound_x, compound_y)
    }

    fun find_or_create_pool(pools: &mut vector<PoolFees>, pool_id: address): u64 {
        let idx = find_pool_index(pools, pool_id);
        if (idx == vector::length(pools)) {
            let pf = PoolFees {
                pool_id,
                lp_accrued_x: 0u128,
                lp_accrued_y: 0u128,
                protocol_accrued_x: 0u128,
                protocol_accrued_y: 0u128,
                creator_accrued_x: 0u128,
                creator_accrued_y: 0u128,
            };
            vector::push_back(pools, pf);
            vector::length(pools) - 1u64
        } else {
            idx
        }
    }

    fun find_pool_index(list: &vector<PoolFees>, pool_id: address): u64 {
        let len = vector::length(list);
        let mut i = 0u64;
        while (i < len) {
            let pf = vector::borrow(list, i);
            if (pf.pool_id == pool_id) {
                return i
            };
            i = i + 1u64;
        };
        len
    }
}
