module 0xA11CE::LPPositionNFT {
    use std::vector;
    use std::string::{Self, String};
    use sui::object::{Self, UID};
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use 0xA11CE::utils;

    public struct LPPosition has key, store {
        id: UID,
        pool_id: address,
        lp_amount: u128,
        initial_deposit_x: u128,  // Track initial deposit for IL calculation
        initial_deposit_y: u128,
        accrued_fee_x: u128,
        accrued_fee_y: u128,
        metadata: vector<u8>,
    }

    public struct NFTStore has key {
        id: UID,
        next_id: u64,
    }

    const EINSUFFICIENT_LP: u64 = 101;
    const ENON_ZERO_LP: u64 = 102;

    public fun initialize(ctx: &mut TxContext) {
        let store = NFTStore {
            id: object::new(ctx),
            next_id: 1u64,
        };
        transfer::transfer(store, tx_context::sender(ctx));
    }

    /// Mint a new LP position NFT (returns the position, caller should transfer)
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

    /// Update position LP amount and fees
    /// Use add_lp and remove_lp separately instead of signed delta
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

    /// Remove LP from position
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

    /// Update initial deposit amounts (for additional liquidity)
    public fun update_initial_deposit(pos: &mut LPPosition, add_x: u128, add_y: u128) {
        pos.initial_deposit_x = pos.initial_deposit_x + add_x;
        pos.initial_deposit_y = pos.initial_deposit_y + add_y;
    }

    /// Burn NFT when position is fully withdrawn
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

    /// Calculate current position value in terms of token amounts
    /// Returns (current_x, current_y) based on LP share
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

    /// Calculate impermanent loss in basis points
    /// IL occurs when price ratio changes from initial deposit
    /// Returns IL as bps (positive value indicates loss)
    public fun calculate_impermanent_loss(
        pos: &LPPosition,
        current_x: u128,
        current_y: u128,
        current_price_ratio: u128  // current_price_ratio = (reserve_x * 1e18) / reserve_y
    ): u128 {
        if (pos.initial_deposit_x == 0u128 || pos.initial_deposit_y == 0u128) {
            return 0u128
        };
        
        // Initial price ratio (scaled by 1e18)
        let initial_price_ratio = if (pos.initial_deposit_y == 0u128) {
            return 0u128
        } else {
            (pos.initial_deposit_x * 1000000000000000000u128) / pos.initial_deposit_y
        };
        
        // If price hasn't changed, no IL
        if (initial_price_ratio == current_price_ratio) {
            return 0u128
        };
        
        // Value if held: initial_x + initial_y * (current_price / initial_price)
        // Simplified: we compare current value vs initial value
        let current_value = current_x + current_y;
        let initial_value = pos.initial_deposit_x + pos.initial_deposit_y;
        
        if (initial_value == 0u128) {
            return 0u128
        };
        
        // IL in bps = ((initial_value - current_value) * 10000) / initial_value
        if (initial_value > current_value) {
            let loss = initial_value - current_value;
            (loss * 10000u128) / initial_value
        } else {
            0u128
        }
    }

    // Getters
    public fun get_lp_amount(pos: &LPPosition): u128 { pos.lp_amount }
    public fun get_pool_id(pos: &LPPosition): address { pos.pool_id }
    public fun get_accrued_fees(pos: &LPPosition): (u128, u128) {
        (pos.accrued_fee_x, pos.accrued_fee_y)
    }
    public fun get_initial_deposit(pos: &LPPosition): (u128, u128) {
        (pos.initial_deposit_x, pos.initial_deposit_y)
    }

    /// Get position ID (for event emission)
    public fun get_position_id(pos: &LPPosition): address {
        object::uid_to_address(&pos.id)
    }
}
