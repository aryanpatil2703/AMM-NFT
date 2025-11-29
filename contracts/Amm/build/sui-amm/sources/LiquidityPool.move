module 0xA11CE::LiquidityPool {
    use std::vector;
    use sui::object::{Self, UID};
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use sui::event;
    use sui::clock::{Self as clock, Clock};
    use 0xA11CE::utils;
    use 0xA11CE::SlippageProtection;
    use 0xA11CE::FeeDistributor;

    // Pool resource
    public struct Pool has key, store {
        id: UID,
        token_x: address,
        token_y: address,
        reserve_x: u128,
        reserve_y: u128,
        total_lp: u128,
        fee_bps: u64,         // e.g. 30 => 0.30%
        protocol_fee_share_bps: u64, // part of fee that goes to protocol (bps of fee), e.g. 500 = 5% of fee
        accrued_fee_x: u128,
        accrued_fee_y: u128,
        creator: address,
    }

    const CREATOR_REWARD_BPS: u64 = 200;

    /// Events
    public struct LiquidityAdded has copy, drop {
        pool_id: address,
        amount_x: u128,
        amount_y: u128,
        lp_minted: u128,
    }

    public struct LiquidityRemoved has copy, drop {
        pool_id: address,
        lp_burned: u128,
        amount_x: u128,
        amount_y: u128,
    }

    public struct SwapExecuted has copy, drop {
        pool_id: address,
        token_in: address,
        token_out: address,
        amount_in: u128,
        amount_out: u128,
        fee: u128,
        price_impact_bps: u128,
    }

    const EZERO_LP_SUPPLY: u64 = 1;
    const EINSUFFICIENT_OUTPUT: u64 = 2;
    const EINVALID_RATIO: u64 = 3;

    public fun new(token_x: address, token_y: address, fee_bps: u64, ctx: &mut TxContext): Pool {
        Pool {
            id: object::new(ctx),
            token_x,
            token_y,
            reserve_x: 0u128,
            reserve_y: 0u128,
            total_lp: 0u128,
            fee_bps,
            protocol_fee_share_bps: 500u64,
            accrued_fee_x: 0u128,
            accrued_fee_y: 0u128,
            creator: tx_context::sender(ctx),
        }
    }

    /// Add liquidity. Returns LP minted.
    public fun add_liquidity(pool: &mut Pool, amount_x: u128, amount_y: u128): u128 {
        // If pool is empty, initial LP minted = floor(sqrt(amount_x * amount_y))
        if (pool.total_lp == 0u128) {
            let minted = utils::integer_sqrt_u128(amount_x * amount_y);
            pool.reserve_x = pool.reserve_x + amount_x;
            pool.reserve_y = pool.reserve_y + amount_y;
            pool.total_lp = pool.total_lp + minted;
            minted
        } else {
            // enforce ratio: amount_y ~= amount_x * reserve_y / reserve_x (±0.5% tolerance)
            let required_y = utils::mul_div_u128(amount_x, pool.reserve_y, pool.reserve_x);
            let ok = approx_equal_u128(required_y, amount_y, 50u64); // tolerance in bps (0.5% = 50 bps)
            assert!(ok, EINVALID_RATIO);
            let minted = utils::mul_div_u128(amount_x, pool.total_lp, pool.reserve_x);
            pool.reserve_x = pool.reserve_x + amount_x;
            pool.reserve_y = pool.reserve_y + amount_y;
            pool.total_lp = pool.total_lp + minted;
            minted
        }
    }

    /// Entry function for adding liquidity with event emission
    public entry fun add_liquidity_entry(
        pool: &mut Pool,
        amount_x: u128,
        amount_y: u128,
        ctx: &mut TxContext
    ) {
        let lp_minted = add_liquidity(pool, amount_x, amount_y);
        event::emit(LiquidityAdded {
            pool_id: object::uid_to_address(&pool.id),
            amount_x,
            amount_y,
            lp_minted
        });
    }

    /// Remove liquidity. Returns (amount_x, amount_y)
    public fun remove_liquidity(pool: &mut Pool, lp_amount: u128): (u128, u128) {
        assert!(pool.total_lp > 0u128, EZERO_LP_SUPPLY);
        let amount_x = utils::mul_div_u128(lp_amount, pool.reserve_x, pool.total_lp);
        let amount_y = utils::mul_div_u128(lp_amount, pool.reserve_y, pool.total_lp);
        pool.reserve_x = pool.reserve_x - amount_x;
        pool.reserve_y = pool.reserve_y - amount_y;
        pool.total_lp = pool.total_lp - lp_amount;
        (amount_x, amount_y)
    }

    /// Entry function for removing liquidity with event emission
    public entry fun remove_liquidity_entry(
        pool: &mut Pool,
        lp_amount: u128,
        min_x: u128,
        min_y: u128,
        ctx: &mut TxContext
    ) {
        let (amount_x, amount_y) = remove_liquidity(pool, lp_amount);
        SlippageProtection::check_min_output(amount_x, min_x);
        SlippageProtection::check_min_output(amount_y, min_y);
        event::emit(LiquidityRemoved {
            pool_id: object::uid_to_address(&pool.id),
            lp_burned: lp_amount,
            amount_x,
            amount_y
        });
    }

    /// Swap input X for output Y. Returns output amount.
    public fun swap_x_for_y(pool: &mut Pool, amount_in: u128, min_out: u128): (u128, u128, u128) {
        // Apply fee
        let fee_numer = 10000u128 - (pool.fee_bps as u128);
        let input_with_fee = (amount_in * fee_numer) / 10000u128;

        let numerator = input_with_fee * pool.reserve_y;
        let denominator = pool.reserve_x + input_with_fee;
        let output = numerator / denominator;

        assert!(output >= min_out, EINSUFFICIENT_OUTPUT);

        // Update reserves: add full input to reserve_x (fees included), subtract output from reserve_y
        pool.reserve_x = pool.reserve_x + amount_in;
        pool.reserve_y = pool.reserve_y - output;

        // Compute fee amount (actual fee) = amount_in - input_with_fee
        let fee_amount = amount_in - input_with_fee;
        // Protocol share from the fee: protocol_fee_share_bps of fee
        let protocol_share = utils::mul_div_u128(fee_amount, pool.protocol_fee_share_bps as u128, 10000u128);
        let lp_share = fee_amount - protocol_share;

        // Accumulate fee for LPs
        pool.accrued_fee_x = pool.accrued_fee_x + lp_share;

        (output, lp_share, protocol_share)
    }

    /// Entry function for swapping X for Y with event emission
    public entry fun swap_x_for_y_entry(
        pool: &mut Pool,
        fee_store: &mut FeeDistributor::FeeStore,
        amount_in: u128,
        min_out: u128,
        max_price_numer: u128,
        max_price_denom: u128,
        deadline_ms: u64,
        clock_ref: &Clock,
        ctx: &mut TxContext
    ) {
        let now = clock::timestamp_ms(clock_ref);
        SlippageProtection::check_deadline(now, deadline_ms);

        let expected = SlippageProtection::calculate_expected_output(
            amount_in,
            pool.reserve_x,
            pool.reserve_y,
            pool.fee_bps
        );

        let (output, lp_fee, protocol_fee) = swap_x_for_y(pool, amount_in, min_out);
        SlippageProtection::check_limit_price(amount_in, output, max_price_numer, max_price_denom);
        let price_impact = SlippageProtection::price_impact(expected, output);

        let creator_fee = utils::mul_div_u128(protocol_fee, CREATOR_REWARD_BPS as u128, 10000u128);
        let protocol_after_creator = protocol_fee - creator_fee;

        FeeDistributor::accrue_fees(
            fee_store,
            get_pool_id(pool),
            pool.creator,
            lp_fee,
            0u128,
            protocol_after_creator,
            0u128,
            creator_fee,
            0u128
        );
        
        event::emit(SwapExecuted {
            pool_id: object::uid_to_address(&pool.id),
            token_in: pool.token_x,
            token_out: pool.token_y,
            amount_in,
            amount_out: output,
            fee: amount_in - ((amount_in * (10000u128 - (pool.fee_bps as u128))) / 10000u128),
            price_impact_bps: price_impact
        });
    }

    /// Swap input Y for output X.
    public fun swap_y_for_x(pool: &mut Pool, amount_in: u128, min_out: u128): (u128, u128, u128) {
        let fee_numer = 10000u128 - (pool.fee_bps as u128);
        let input_with_fee = (amount_in * fee_numer) / 10000u128;
        let numerator = input_with_fee * pool.reserve_x;
        let denominator = pool.reserve_y + input_with_fee;
        let output = numerator / denominator;
        assert!(output >= min_out, EINSUFFICIENT_OUTPUT);
        pool.reserve_y = pool.reserve_y + amount_in;
        pool.reserve_x = pool.reserve_x - output;
        let fee_amount = amount_in - input_with_fee;
        let protocol_share = utils::mul_div_u128(fee_amount, pool.protocol_fee_share_bps as u128, 10000u128);
        let lp_share = fee_amount - protocol_share;
        pool.accrued_fee_y = pool.accrued_fee_y + lp_share;
        (output, lp_share, protocol_share)
    }

    /// Entry function for swapping Y for X with event emission
    public entry fun swap_y_for_x_entry(
        pool: &mut Pool,
        fee_store: &mut FeeDistributor::FeeStore,
        amount_in: u128,
        min_out: u128,
        max_price_numer: u128,
        max_price_denom: u128,
        deadline_ms: u64,
        clock_ref: &Clock,
        ctx: &mut TxContext
    ) {
        let now = clock::timestamp_ms(clock_ref);
        SlippageProtection::check_deadline(now, deadline_ms);

        let expected = SlippageProtection::calculate_expected_output(
            amount_in,
            pool.reserve_y,
            pool.reserve_x,
            pool.fee_bps
        );

        let (output, lp_fee, protocol_fee) = swap_y_for_x(pool, amount_in, min_out);
        SlippageProtection::check_limit_price(amount_in, output, max_price_numer, max_price_denom);
        let price_impact = SlippageProtection::price_impact(expected, output);

        let creator_fee = utils::mul_div_u128(protocol_fee, CREATOR_REWARD_BPS as u128, 10000u128);
        let protocol_after_creator = protocol_fee - creator_fee;

        FeeDistributor::accrue_fees(
            fee_store,
            get_pool_id(pool),
            pool.creator,
            0u128,
            lp_fee,
            0u128,
            protocol_after_creator,
            0u128,
            creator_fee
        );
        
        event::emit(SwapExecuted {
            pool_id: object::uid_to_address(&pool.id),
            token_in: pool.token_y,
            token_out: pool.token_x,
            amount_in,
            amount_out: output,
            fee: amount_in - ((amount_in * (10000u128 - (pool.fee_bps as u128))) / 10000u128),
            price_impact_bps: price_impact
        });
    }

    // ------------------ Helper functions ------------------
    fun approx_equal_u128(expected: u128, actual: u128, tol_bps: u64): bool {
        // returns true if actual within expected*(1 ± tol_bps/10000)
        if (expected == 0u128) {
            return actual == 0u128
        };
        let diff = if (expected > actual) {
            expected - actual
        } else {
            actual - expected
        };
        let tol = (expected * (tol_bps as u128)) / 10000u128;
        diff <= tol
    }

    // Getters
    public fun get_reserves(pool: &Pool): (u128, u128) {
        (pool.reserve_x, pool.reserve_y)
    }

    public fun get_total_lp(pool: &Pool): u128 {
        pool.total_lp
    }

    public fun get_accrued_fees(pool: &Pool): (u128, u128) {
        (pool.accrued_fee_x, pool.accrued_fee_y)
    }

    public fun get_fee_bps(pool: &Pool): u64 {
        pool.fee_bps
    }

    public fun get_tokens(pool: &Pool): (address, address) {
        (pool.token_x, pool.token_y)
    }

    /// Get pool ID (for event emission)
    public fun get_pool_id(pool: &Pool): address {
        object::uid_to_address(&pool.id)
    }

    /// Transfer a pool (helper function for cross-module transfers)
    public fun transfer_pool(pool: Pool, recipient: address) {
        transfer::transfer(pool, recipient);
    }
}
