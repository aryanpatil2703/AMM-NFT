module amm::LPPositionNFT {
    use std::vector;
    use std::string::{Self, String};
    use sui::object::{Self, UID};
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use amm::utils;
    use amm::LiquidityPool;
    use amm::FeeDistributor;

    // LP NFT that represents a liquidity position
    public struct LPPosition has key, store {
        id: UID,
        pool_id: address,
        lp_amount: u128,
        initial_deposit_x: u128,
        initial_deposit_y: u128,
        accrued_fee_x: u128,
        accrued_fee_y: u128,
        metadata: vector<u8>,
    }

    // Simple NFT store for minting unique ids (shared object requires 'store' ability)
    public struct NFTStore has key, store {
        id: UID,
        next_id: u64,
    }

    const EINSUFFICIENT_LP: u64 = 101;
    const ENON_ZERO_LP: u64 = 102;

    /// Initialize NFT store and give it to tx sender
    fun init(ctx: &mut TxContext) {
        let store = NFTStore {
            id: object::new(ctx),
            next_id: 1u64,
        };
        transfer::share_object(store);
    }

    #[test_only]
    public fun initialize(ctx: &mut TxContext) {
        init(ctx)
    }

    /// Mint a new LP position NFT (returns the position object; caller should transfer to recipient)
    public fun mint(
        store: &mut NFTStore,
        pool_id: address,
        lp_amount: u128,
        initial_x: u128,
        initial_y: u128,
        metadata: vector<u8>,
        ctx: &mut TxContext
    ): LPPosition {
        let id = store.next_id;
        store.next_id = id + 1u64;
        LPPosition {
            id: object::new(ctx),
            pool_id,
            lp_amount,
            initial_deposit_x: initial_x,
            initial_deposit_y: initial_y,
            accrued_fee_x: 0u128,
            accrued_fee_y: 0u128,
            metadata
        }
    }

    /// Transfer an LP position (helper function for cross-module transfers)
    public fun transfer_position(position: LPPosition, recipient: address) {
        transfer::transfer(position, recipient);
    }

    /// Update position: add LP + track fees credited to position
    public fun update_position_add(
        pos: &mut LPPosition,
        lp_to_add: u128,
        fee_x: u128,
        fee_y: u128
    ) {
        pos.lp_amount = pos.lp_amount + lp_to_add;
        pos.accrued_fee_x = pos.accrued_fee_x + fee_x;
        pos.accrued_fee_y = pos.accrued_fee_y + fee_y;
    }

    /// Remove LP from position + track credited fees
    public fun update_position_remove(
        pos: &mut LPPosition,
        lp_to_remove: u128,
        fee_x: u128,
        fee_y: u128
    ) {
        assert!(pos.lp_amount >= lp_to_remove, EINSUFFICIENT_LP);
        pos.lp_amount = pos.lp_amount - lp_to_remove;
        pos.accrued_fee_x = pos.accrued_fee_x + fee_x;
        pos.accrued_fee_y = pos.accrued_fee_y + fee_y;
    }

    /// Update initial deposit snapshot (when user adds more liquidity into the same position)
    public fun update_initial_deposit(pos: &mut LPPosition, add_x: u128, add_y: u128) {
        pos.initial_deposit_x = pos.initial_deposit_x + add_x;
        pos.initial_deposit_y = pos.initial_deposit_y + add_y;
    }

    /// Burn NFT when fully withdrawn
    public fun burn(pos: LPPosition) {
        assert!(pos.lp_amount == 0u128, ENON_ZERO_LP);
        let LPPosition {
            id,
            pool_id: _,
            lp_amount: _,
            initial_deposit_x: _,
            initial_deposit_y: _,
            accrued_fee_x: _,
            accrued_fee_y: _,
            metadata: _
        } = pos;
        object::delete(id);
    }

    /// Calculate current token amounts for this position (pro-rata)
    public fun calculate_position_value(
        pos: &LPPosition,
        reserve_x: u128,
        reserve_y: u128,
        total_lp: u128
    ): (u128, u128) {
        if (total_lp == 0u128) {
            return (0u128, 0u128)
        };
        let current_x = utils::mul_div_u128(pos.lp_amount, reserve_x, total_lp);
        let current_y = utils::mul_div_u128(pos.lp_amount, reserve_y, total_lp);
        (current_x, current_y)
    }

    /// Calculate impermanent loss in basis points (bps)
    /// Uses a simplified comparison of initial vs current value (in token units).
    public fun calculate_impermanent_loss(
        pos: &LPPosition,
        current_x: u128,
        current_y: u128,
        current_price_ratio: u128  // (reserve_x * 1e18) / reserve_y
    ): u128 {
        if (pos.initial_deposit_x == 0u128 || pos.initial_deposit_y == 0u128) {
            return 0u128
        };
        
        // initial price ratio scaled by 1e18
        let initial_price_ratio = if (pos.initial_deposit_y == 0u128) {
            return 0u128
        } else {
            (pos.initial_deposit_x * 1000000000000000000u128) / pos.initial_deposit_y
        };

        if (initial_price_ratio == 0u128 || current_price_ratio == 0u128) { return 0u128 };
        if (initial_price_ratio == current_price_ratio) { return 0u128 };

        // r_scaled = r * 1e18 where r = current/initial
        let scale = 1000000000000000000u128; // 1e18
        let r_scaled = (current_price_ratio * scale) / initial_price_ratio; // r * 1e18
        if (r_scaled == 0u128) { return 0u128 };

        // sqrt_r_scaled = sqrt(r_scaled * scale) = sqrt(r*1e18 * 1e18) = sqrt(r) * 1e18
        let sqrt_r_scaled = utils::integer_sqrt_u128(r_scaled * scale);

        // ratio_scaled = (2*sqrt(r)/(1+r)) scaled to 1e18
        let denom = scale + r_scaled; if (denom == 0u128) { return 0u128 };
        let numerator = 2u128 * sqrt_r_scaled * scale;
        let ratio_scaled = numerator / denom;
        if (ratio_scaled > scale) { return 0u128 };
        let il_fraction_scaled = scale - ratio_scaled;
        (il_fraction_scaled * 10000u128) / scale
    }

    // Basic getters
    public fun get_lp_amount(pos: &LPPosition): u128 { pos.lp_amount }
    public fun get_pool_id(pos: &LPPosition): address { pos.pool_id }
    public fun get_accrued_fees(pos: &LPPosition): (u128, u128) {
        (pos.accrued_fee_x, pos.accrued_fee_y)
    }
    public fun get_initial_deposit(pos: &LPPosition): (u128, u128) {
        (pos.initial_deposit_x, pos.initial_deposit_y)
    }

    /// Get position ID (for event emission / external lookup)
    public fun get_position_id(pos: &LPPosition): address {
        object::uid_to_address(&pos.id)
    }

    //
    // ------------ Dynamic Metadata API (read-only) -------------
    //

    /// Typed struct for metadata returned on-chain. Off-chain clients can convert to JSON/SVG.
    public struct PositionMetadata has copy, drop, store {
        current_x: u128,
        current_y: u128,
        recorded_accrued_x: u128,
        recorded_accrued_y: u128,
        pool_unclaimed_lp_fee_x: u128,
        pool_unclaimed_lp_fee_y: u128,
        impermanent_loss_bps: u128,
        initial_deposit_x: u128,
        initial_deposit_y: u128,
    }

    /// Returns live metadata for `pos` by querying pool reserves and FeeDistributor.
    /// DOES NOT change on-chain state.
    public fun get_dynamic_metadata<X, Y>(
        pos: &LPPosition,
        pool: &LiquidityPool::Pool<X, Y>,
        fee_store: &FeeDistributor::FeeStore,
    ): PositionMetadata {
        // pool state
        let (reserve_x, reserve_y) = LiquidityPool::get_reserves(pool);
        let total_lp = LiquidityPool::get_total_lp(pool);

        // current token amounts owned
        let (current_x, current_y) = calculate_position_value(pos, reserve_x, reserve_y, total_lp);

        // price ratio scaled by 1e18
        let price_ratio = if (reserve_y == 0u128) {
            0u128
        } else {
            (reserve_x * 1000000000000000000u128) / reserve_y
        };

        // impermanent loss bps
        let il_bps = calculate_impermanent_loss(pos, current_x, current_y, price_ratio);

        // pool-level LP fees
        let (pool_lp_x, pool_lp_y) = FeeDistributor::get_lp_fees(fee_store, pos.pool_id);

        // pro-rata share of pool LP fees
        let pool_unclaimed_x = if (total_lp == 0u128) {
            0u128
        } else {
            utils::mul_div_u128(pool_lp_x, pos.lp_amount, total_lp)
        };
        let pool_unclaimed_y = if (total_lp == 0u128) {
            0u128
        } else {
            utils::mul_div_u128(pool_lp_y, pos.lp_amount, total_lp)
        };

        PositionMetadata {
            current_x,
            current_y,
            recorded_accrued_x: pos.accrued_fee_x,
            recorded_accrued_y: pos.accrued_fee_y,
            pool_unclaimed_lp_fee_x: pool_unclaimed_x,
            pool_unclaimed_lp_fee_y: pool_unclaimed_y,
            impermanent_loss_bps: il_bps,
            initial_deposit_x: pos.initial_deposit_x,
            initial_deposit_y: pos.initial_deposit_y
        }
    }

        /// Pure helper: compute the same PositionMetadata as `get_dynamic_metadata`
    /// but from primitive numeric inputs. This is intended for unit tests.
    public fun compute_metadata_from_parts(
        lp_amount: u128,
        initial_x: u128,
        initial_y: u128,
        recorded_accrued_x: u128,
        recorded_accrued_y: u128,
        reserve_x: u128,
        reserve_y: u128,
        total_lp: u128,
        pool_lp_x: u128,
        pool_lp_y: u128
    ): PositionMetadata {
        // current token amounts
        let (current_x, current_y) = if (total_lp == 0u128) {
            (0u128, 0u128)
        } else {
            (
                utils::mul_div_u128(lp_amount, reserve_x, total_lp),
                utils::mul_div_u128(lp_amount, reserve_y, total_lp)
            )
        };

        // price ratio scaled by 1e18
        let price_ratio = if (reserve_y == 0u128) { 0u128 }
            else { (reserve_x * 1000000000000000000u128) / reserve_y };

        // impermanent loss bps (reuse existing logic)
        let il_bps = {
            if (initial_x == 0u128 || initial_y == 0u128) {
                0u128
            } else {
                // compute initial price ratio (not strictly used in simplified IL)
                let _initial_price_ratio = (initial_x * 1000000000000000000u128) / initial_y;
                let current_value = current_x + current_y;
                let initial_value = initial_x + initial_y;
                if (initial_value == 0u128) {
                    0u128
                } else if (initial_value > current_value) {
                    let loss = initial_value - current_value;
                    (loss * 10000u128) / initial_value
                } else {
                    0u128
                }
            }
        };

        // pool-level pro-rata LP fees
        let pool_unclaimed_x = if (total_lp == 0u128) {
            0u128
        } else {
            utils::mul_div_u128(pool_lp_x, lp_amount, total_lp)
        };
        let pool_unclaimed_y = if (total_lp == 0u128) {
            0u128
        } else {
            utils::mul_div_u128(pool_lp_y, lp_amount, total_lp)
        };

        PositionMetadata {
            current_x,
            current_y,
            recorded_accrued_x,
            recorded_accrued_y,
            pool_unclaimed_lp_fee_x: pool_unclaimed_x,
            pool_unclaimed_lp_fee_y: pool_unclaimed_y,
            impermanent_loss_bps: il_bps,
            initial_deposit_x: initial_x,
            initial_deposit_y: initial_y
        }
    }

}
