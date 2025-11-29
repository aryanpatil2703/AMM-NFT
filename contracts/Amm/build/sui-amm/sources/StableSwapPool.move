module amm::StableSwapPool {
    use sui::object::{Self, UID};
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use sui::event;
    use amm::utils;
    use amm::FeeDistributor;
    use amm::SlippageProtection;
    use sui::clock::{Self as clock, Clock};

    /// Two-asset stable swap pool: token_x/token_y
    public struct StablePool has key, store {
        id: UID,
        token_x: address,
        token_y: address,
        reserve_x: u128,
        reserve_y: u128,
        amp: u128,                      // amplification coefficient
        total_lp: u128,
        fee_bps: u64,                   // trading fee in basis points (e.g. 5 = 0.05%, 30 = 0.3%)
        protocol_fee_share_bps: u64,    // how much of the fee goes to protocol (part of fee, not trade amount)
        accrued_fee_x: u128,            // LP fee accrual in token_x
        accrued_fee_y: u128,
        creator: address,
    }

    /// Events
    public struct StableLiquidityAdded has copy, drop {
        pool_id: address,
        amount_x: u128,
        amount_y: u128,
        lp_minted: u128,
    }

    public struct StableLiquidityRemoved has copy, drop {
        pool_id: address,
        lp_burned: u128,
        amount_x: u128,
        amount_y: u128,
    }

    public struct StableSwapExecuted has copy, drop {
        pool_id: address,
        token_in: address,
        token_out: address,
        amount_in: u128,
        amount_out: u128,
        fee: u128,
        price_impact_bps: u128,
    }

    const E_INSUFFICIENT_OUTPUT: u64 = 1;
    const E_ZERO_SUPPLY: u64 = 2;
    const E_NO_CONVERGENCE: u64 = 3;

    const ITER_LIMIT: u64 = 255;
    const CREATOR_REWARD_BPS: u64 = 200; // 2% of protocol fees go to pool creator

    /// Create a new StableSwap pool (no coins moved here; just initialize struct).
    public fun new(
        token_x: address,
        token_y: address,
        amp: u128,
        fee_bps: u64,
        ctx: &mut TxContext
    ): StablePool {
        StablePool {
            id: object::new(ctx),
            token_x,
            token_y,
            reserve_x: 0u128,
            reserve_y: 0u128,
            amp,
            total_lp: 0u128,
            fee_bps,
            protocol_fee_share_bps: 500u64, // 5% of fee goes to protocol (example)
            accrued_fee_x: 0u128,
            accrued_fee_y: 0u128,
            creator: tx_context::sender(ctx),
        }
    }

    //
    // --------- Liquidity operations ----------
    //

    /// Add liquidity. Caller must have already transferred coins into the pool object
    /// before calling this (via a higher-level entry function).
    ///
    /// Returns LP tokens minted.
    public fun add_liquidity(
        pool: &mut StablePool,
        amount_x: u128,
        amount_y: u128
    ): u128 {
        if (pool.total_lp == 0u128) {
            // initial deposit
            pool.reserve_x = pool.reserve_x + amount_x;
            pool.reserve_y = pool.reserve_y + amount_y;
            let minted = utils::integer_sqrt_u128(amount_x * amount_y);
            pool.total_lp = minted;
            minted
        } else {
            // compute D before and after deposit
            let d0 = get_d_two(pool.reserve_x, pool.reserve_y, pool.amp);
            let new_x = pool.reserve_x + amount_x;
            let new_y = pool.reserve_y + amount_y;
            let d1 = get_d_two(new_x, new_y, pool.amp);
            assert!(d1 > d0, 10);

            // LP minted proportional to increase in invariant
            let minted = utils::mul_div_u128(pool.total_lp, (d1 - d0), d0);

            pool.reserve_x = new_x;
            pool.reserve_y = new_y;
            pool.total_lp = pool.total_lp + minted;

            minted
        }
    }

    /// Remove liquidity by burning LP tokens.
    /// Caller must burn LP position NFT / update LPPosition separately.
    ///
    /// Returns (amount_x, amount_y) owed to LP.
    public fun remove_liquidity(
        pool: &mut StablePool,
        lp_amount: u128
    ): (u128, u128) {
        assert!(pool.total_lp > 0u128, E_ZERO_SUPPLY);

        let amount_x = utils::mul_div_u128(lp_amount, pool.reserve_x, pool.total_lp);
        let amount_y = utils::mul_div_u128(lp_amount, pool.reserve_y, pool.total_lp);

        pool.reserve_x = pool.reserve_x - amount_x;
        pool.reserve_y = pool.reserve_y - amount_y;
        pool.total_lp = pool.total_lp - lp_amount;

        (amount_x, amount_y)
    }

    //
    // --------- Swap operations ----------
    //

    /// Swap token X for token Y.
    /// High-level caller must:
    ///  - take Coin<X> from user,
    ///  - call this function to get `dy`,
    ///  - then send Coin<Y> (dy) to user from pool.
    ///
    /// `amount_in` = amount of token X user sends to pool
    /// `min_out`   = slippage protection (minimum Y user accepts)
    public fun swap_x_for_y(
        pool: &mut StablePool,
        amount_in: u128,
        min_out: u128
    ): (u128, u128, u128) {
        let fee_numer = 10000u128 - (pool.fee_bps as u128);
        let input_with_fee = amount_in * fee_numer / 10000u128;

        let d = get_d_two(pool.reserve_x, pool.reserve_y, pool.amp);

        let x_new = pool.reserve_x + input_with_fee;

        // Calculate new Y after swap
        let y_new = get_y_given_d(
            x_new,
            pool.reserve_y,
            d,
            pool.amp
        );

        // Compute output: if y_new increased (numerical issue), treat as zero output
        let dy = if (y_new < pool.reserve_y) { 
            pool.reserve_y - y_new 
        } else { 
            0u128 
        };
        assert!(dy >= min_out, E_INSUFFICIENT_OUTPUT);

        // full amount_in goes into reserve_x
        pool.reserve_x = pool.reserve_x + amount_in;
        // user gets dy from reserve_y
        pool.reserve_y = pool.reserve_y - dy;

        let fee_amount = amount_in - input_with_fee;
        let protocol_share = utils::mul_div_u128(
            fee_amount,
            (pool.protocol_fee_share_bps as u128),
            10000u128
        );
        let lp_share = fee_amount - protocol_share;

        pool.accrued_fee_x = pool.accrued_fee_x + lp_share;

        (dy, lp_share, protocol_share)
    }

    /// Swap token Y for token X (mirror of swap_x_for_y).
    public fun swap_y_for_x(
        pool: &mut StablePool,
        amount_in: u128,
        min_out: u128
    ): (u128, u128, u128) {
        let fee_numer = 10000u128 - (pool.fee_bps as u128);
        let input_with_fee = amount_in * fee_numer / 10000u128;

        let d = get_d_two(pool.reserve_x, pool.reserve_y, pool.amp);

        let y_new_in = pool.reserve_y + input_with_fee;

        // Now treat y as the “changed” asset and solve for x
        let x_new = get_y_given_d(
            y_new_in,
            pool.reserve_x,
            d,
            pool.amp
        );

        assert!(x_new <= pool.reserve_x, E_INSUFFICIENT_OUTPUT);
        let dx = pool.reserve_x - x_new;
        assert!(dx >= min_out, E_INSUFFICIENT_OUTPUT);

        pool.reserve_y = pool.reserve_y + amount_in;
        pool.reserve_x = pool.reserve_x - dx;

        let fee_amount = amount_in - input_with_fee;
        let protocol_share = utils::mul_div_u128(
            fee_amount,
            (pool.protocol_fee_share_bps as u128),
            10000u128
        );
        let lp_share = fee_amount - protocol_share;

        pool.accrued_fee_y = pool.accrued_fee_y + lp_share;

        (dx, lp_share, protocol_share)
    }

    /// Entry swap with slippage enforcement and fee accrual
    public entry fun swap_x_for_y_entry(
        pool: &mut StablePool,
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

        let (dy, lp_fee, protocol_fee) = swap_x_for_y(pool, amount_in, min_out);
        SlippageProtection::check_limit_price(amount_in, dy, max_price_numer, max_price_denom);

        let expected = SlippageProtection::calculate_expected_output(
            amount_in,
            pool.reserve_x,
            pool.reserve_y,
            pool.fee_bps
        );
        let price_impact = SlippageProtection::price_impact(expected, dy);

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

        event::emit(StableSwapExecuted {
            pool_id: get_pool_id(pool),
            token_in: pool.token_x,
            token_out: pool.token_y,
            amount_in,
            amount_out: dy,
            fee: amount_in - ((amount_in * (10000u128 - (pool.fee_bps as u128))) / 10000u128),
            price_impact_bps: price_impact
        });
    }

    public entry fun swap_y_for_x_entry(
        pool: &mut StablePool,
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

        let (dx, lp_fee, protocol_fee) = swap_y_for_x(pool, amount_in, min_out);
        SlippageProtection::check_limit_price(amount_in, dx, max_price_numer, max_price_denom);

        let expected = SlippageProtection::calculate_expected_output(
            amount_in,
            pool.reserve_y,
            pool.reserve_x,
            pool.fee_bps
        );
        let price_impact = SlippageProtection::price_impact(expected, dx);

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

        event::emit(StableSwapExecuted {
            pool_id: get_pool_id(pool),
            token_in: pool.token_y,
            token_out: pool.token_x,
            amount_in,
            amount_out: dx,
            fee: amount_in - ((amount_in * (10000u128 - (pool.fee_bps as u128))) / 10000u128),
            price_impact_bps: price_impact
        });
    }

    //
    // --------- Core Curve math (N = 2) ----------
    //

    /// Compute invariant D for two balances x,y and amplification A.
    fun get_d_two(
        x: u128,
        y: u128,
        amp: u128
    ): u128 {
        let s = x + y;
        if (s == 0u128) { return 0u128; };

        let n: u128 = 2u128;
        let ann = amp * n;

        let mut d = s;
        let mut i = 0u64;
        while (i < ITER_LIMIT) {
            // d_p part: iterative product
            let mut d_p = d;

            // asset 0
            if (x == 0u128) {
                d_p = 0u128;
            } else {
                d_p = utils::mul_div_u128(d_p, d, x * n);
            };

            // asset 1
            if (y == 0u128) {
                d_p = 0u128;
            } else {
                d_p = utils::mul_div_u128(d_p, d, y * n);
            };

            let d_prev = d;

            // numerator = (ann * s + d_p * n) * d
            let numerator = (ann * s + d_p * n) * d;
            // denominator = (ann - 1) * d + (n + 1) * d_p
            let denominator = (ann - 1u128) * d + (n + 1u128) * d_p;
            if (denominator == 0u128) {
                return d_prev;
            };

            d = numerator / denominator;

            let diff = if (d > d_prev) { d - d_prev } else { d_prev - d };
            if (diff <= 1u128) {
                break;
            };

            i = i + 1u64;
        };

        d
    }

    /// Given new x and invariant D, compute new y such that invariant holds.
    ///
    /// x_new  = updated balance of the changed asset
    /// y_old  = old balance of the other asset (used for b-term)
    fun get_y_given_d(
        x_new: u128,
        y_old: u128,
        d: u128,
        amp: u128
    ): u128 {
        let n: u128 = 2u128;
        let ann = amp * n;

        // c = d^2 / (x_new * n)
        if (x_new == 0u128) {
            return 0u128;
        };
        let mut c = utils::mul_div_u128(d, d, x_new * n);
        // c = c * d / (ann * n)
        if (ann == 0u128) {
            return 0u128;
        };
        c = utils::mul_div_u128(c, d, ann * n);

        // b = y_old + d / ann
        let b = y_old + (d / ann);

        let mut y = d;
        let mut i = 0u64;
        while (i < ITER_LIMIT) {
            let y_prev = y;
            // y = (y^2 + c) / (2*y + b - d)
            let numerator = y * y + c;
            let denom = 2u128 * y + b - d;
            if (denom == 0u128) {
                break;
            };
            y = numerator / denom;

            let diff = if (y > y_prev) { y - y_prev } else { y_prev - y };
            if (diff <= 1u128) {
                break;
            };

            i = i + 1u64;
        };

        y
    }

    public fun get_pool_id(pool: &StablePool): address {
        object::uid_to_address(&pool.id)
    }

    public fun get_creator(pool: &StablePool): address {
        pool.creator
    }

    public fun get_reserves(pool: &StablePool): (u128, u128) {
        (pool.reserve_x, pool.reserve_y)
    }

    public fun get_total_lp(pool: &StablePool): u128 {
        pool.total_lp
    }

    public fun get_amp(pool: &StablePool): u128 {
        pool.amp
    }

    public fun get_d(pool: &StablePool): u128 {
        get_d_two(pool.reserve_x, pool.reserve_y, pool.amp)
    }

    public fun transfer_pool(pool: StablePool, recipient: address) {
        transfer::transfer(pool, recipient);
    }
}
