#[allow(deprecated_usage)]
module amm::StableSwapPool {
    use sui::object::{Self, UID};
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use sui::event;
    use sui::balance::{Self, Balance};
    use sui::coin::{Self, Coin};
    use sui::clock::{Self as clock, Clock};
    use amm::utils;
    use amm::FeeDistributor;
    use amm::SlippageProtection;
    use std::ascii::{Self, String};
    use std::type_name::{Self, TypeName};

    /// Two-asset stable swap pool: token_x/token_y
    public struct StablePool<phantom X, phantom Y> has key, store {
        id: UID,
        balance_x: Balance<X>,
        balance_y: Balance<Y>,
        amp: u128,                      // amplification coefficient
        total_lp: u128,
        fee_bps: u64,                   // trading fee in basis points (e.g. 5 = 0.05%, 30 = 0.3%)
        protocol_fee_share_bps: u64,    // how much of the fee goes to protocol (part of fee, not trade amount)
        accrued_fee_x: Balance<X>,            // LP fee accrual in token_x
        accrued_fee_y: Balance<Y>,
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
        token_in: String,
        token_out: String,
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

    /// Create a new StableSwap pool
    public fun new<X, Y>(
        amp: u128,
        fee_bps: u64,
        ctx: &mut TxContext
    ): StablePool<X, Y> {
        StablePool {
            id: object::new(ctx),
            balance_x: balance::zero(),
            balance_y: balance::zero(),
            amp,
            total_lp: 0u128,
            fee_bps,
            protocol_fee_share_bps: 500u64, // 5% of fee goes to protocol (example)
            accrued_fee_x: balance::zero(),
            accrued_fee_y: balance::zero(),
            creator: tx_context::sender(ctx),
        }
    }

    //
    // --------- Liquidity operations ----------
    //

    /// Add liquidity. Returns LP tokens minted.
    public fun add_liquidity<X, Y>(
        pool: &mut StablePool<X, Y>,
        coin_x: Coin<X>,
        coin_y: Coin<Y>
    ): u128 {
        let amount_x = (coin::value(&coin_x) as u128);
        let amount_y = (coin::value(&coin_y) as u128);
        
        let reserve_x = (balance::value(&pool.balance_x) as u128);
        let reserve_y = (balance::value(&pool.balance_y) as u128);

        let minted = if (pool.total_lp == 0u128) {
            // initial deposit
            let minted = utils::integer_sqrt_u128(amount_x * amount_y);
            pool.total_lp = minted;
            minted
        } else {
            // compute D before and after deposit
            let d0 = get_d_two(reserve_x, reserve_y, pool.amp);
            let new_x = reserve_x + amount_x;
            let new_y = reserve_y + amount_y;
            let d1 = get_d_two(new_x, new_y, pool.amp);
            assert!(d1 > d0, 10);

            // LP minted proportional to increase in invariant
            let minted = utils::mul_div_u128(pool.total_lp, (d1 - d0), d0);

            pool.total_lp = pool.total_lp + minted;
            minted
        };
        
        balance::join(&mut pool.balance_x, coin::into_balance(coin_x));
        balance::join(&mut pool.balance_y, coin::into_balance(coin_y));

        minted
    }

    /// Remove liquidity by burning LP tokens.
    /// Returns (Coin<X>, Coin<Y>) owed to LP.
    public fun remove_liquidity<X, Y>(
        pool: &mut StablePool<X, Y>,
        lp_amount: u128,
        ctx: &mut TxContext
    ): (Coin<X>, Coin<Y>) {
        assert!(pool.total_lp > 0u128, E_ZERO_SUPPLY);
        
        let reserve_x = (balance::value(&pool.balance_x) as u128);
        let reserve_y = (balance::value(&pool.balance_y) as u128);

        let amount_x = utils::mul_div_u128(lp_amount, reserve_x, pool.total_lp);
        let amount_y = utils::mul_div_u128(lp_amount, reserve_y, pool.total_lp);

        pool.total_lp = pool.total_lp - lp_amount;

        let coin_x = coin::take(&mut pool.balance_x, (amount_x as u64), ctx);
        let coin_y = coin::take(&mut pool.balance_y, (amount_y as u64), ctx);

        (coin_x, coin_y)
    }

    //
    // --------- Swap operations ----------
    //

    /// Swap token X for token Y.
    public fun swap_x_for_y<X, Y>(
        pool: &mut StablePool<X, Y>,
        coin_in: Coin<X>,
        min_out: u128,
        ctx: &mut TxContext
    ): (Coin<Y>, u128, u128) {
        let amount_in = (coin::value(&coin_in) as u128);
        
        let fee_numer = 10000u128 - (pool.fee_bps as u128);
        let input_with_fee = amount_in * fee_numer / 10000u128;

        let reserve_x = (balance::value(&pool.balance_x) as u128);
        let reserve_y = (balance::value(&pool.balance_y) as u128);

        let d = get_d_two(reserve_x, reserve_y, pool.amp);

        let x_new = reserve_x + input_with_fee;

        // Calculate new Y after swap
        let y_new = get_y_given_d(
            x_new,
            reserve_y,
            d,
            pool.amp
        );

        // Compute output: if y_new increased (numerical issue), treat as zero output
        let dy = if (y_new < reserve_y) { 
            reserve_y - y_new 
        } else { 
            0u128 
        };
        assert!(dy >= min_out, E_INSUFFICIENT_OUTPUT);

        // full amount_in goes into reserve_x
        balance::join(&mut pool.balance_x, coin::into_balance(coin_in));
        // user gets dy from reserve_y
        let coin_out = coin::take(&mut pool.balance_y, (dy as u64), ctx);

        let fee_amount = amount_in - input_with_fee;
        let protocol_share = utils::mul_div_u128(
            fee_amount,
            (pool.protocol_fee_share_bps as u128),
            10000u128
        );
        let lp_share = fee_amount - protocol_share;

        // Extract fees from balance_x to accrued_fee_x
        // Note: we joined full amount_in to balance_x, so fees are in there.
        // We extract them now.
        // Wait, protocol_share + lp_share = fee_amount.
        
        let lp_fee_coin = coin::take(&mut pool.balance_x, (lp_share as u64), ctx);
        let protocol_fee_coin = coin::take(&mut pool.balance_x, (protocol_share as u64), ctx);
        
        balance::join(&mut pool.accrued_fee_x, coin::into_balance(lp_fee_coin));
        balance::join(&mut pool.accrued_fee_x, coin::into_balance(protocol_fee_coin)); // TODO: Separate protocol fee

        (coin_out, lp_share, protocol_share)
    }

    /// Swap token Y for token X (mirror of swap_x_for_y).
    public fun swap_y_for_x<X, Y>(
        pool: &mut StablePool<X, Y>,
        coin_in: Coin<Y>,
        min_out: u128,
        ctx: &mut TxContext
    ): (Coin<X>, u128, u128) {
        let amount_in = (coin::value(&coin_in) as u128);
        
        let fee_numer = 10000u128 - (pool.fee_bps as u128);
        let input_with_fee = amount_in * fee_numer / 10000u128;

        let reserve_x = (balance::value(&pool.balance_x) as u128);
        let reserve_y = (balance::value(&pool.balance_y) as u128);

        let d = get_d_two(reserve_x, reserve_y, pool.amp);

        let y_new_in = reserve_y + input_with_fee;

        // Now treat y as the “changed” asset and solve for x
        let x_new = get_y_given_d(
            y_new_in,
            reserve_x,
            d,
            pool.amp
        );

        assert!(x_new <= reserve_x, E_INSUFFICIENT_OUTPUT);
        let dx = reserve_x - x_new;
        assert!(dx >= min_out, E_INSUFFICIENT_OUTPUT);

        balance::join(&mut pool.balance_y, coin::into_balance(coin_in));
        let coin_out = coin::take(&mut pool.balance_x, (dx as u64), ctx);

        let fee_amount = amount_in - input_with_fee;
        let protocol_share = utils::mul_div_u128(
            fee_amount,
            (pool.protocol_fee_share_bps as u128),
            10000u128
        );
        let lp_share = fee_amount - protocol_share;

        let lp_fee_coin = coin::take(&mut pool.balance_y, (lp_share as u64), ctx);
        let protocol_fee_coin = coin::take(&mut pool.balance_y, (protocol_share as u64), ctx);

        balance::join(&mut pool.accrued_fee_y, coin::into_balance(lp_fee_coin));
        balance::join(&mut pool.accrued_fee_y, coin::into_balance(protocol_fee_coin)); // TODO: Separate protocol fee

        (coin_out, lp_share, protocol_share)
    }

    /// Entry swap with slippage enforcement and fee accrual
    public entry fun swap_x_for_y_entry<X, Y>(
        pool: &mut StablePool<X, Y>,
        fee_store: &mut FeeDistributor::FeeStore,
        coin_in: Coin<X>,
        min_out: u128,
        max_price_numer: u128,
        max_price_denom: u128,
        deadline_ms: u64,
        clock_ref: &Clock,
        ctx: &mut TxContext
    ) {
        let now = clock::timestamp_ms(clock_ref);
        SlippageProtection::check_deadline(now, deadline_ms);

        let amount_in = (coin::value(&coin_in) as u128);
        let reserve_x = (balance::value(&pool.balance_x) as u128);
        let reserve_y = (balance::value(&pool.balance_y) as u128);

        let (coin_out, lp_fee_val, protocol_fee_val) = swap_x_for_y(pool, coin_in, min_out, ctx);
        
        let amount_out = (coin::value(&coin_out) as u128);
        SlippageProtection::check_limit_price(amount_in, amount_out, max_price_numer, max_price_denom);

        let expected = SlippageProtection::calculate_expected_output(
            amount_in,
            reserve_x,
            reserve_y,
            pool.fee_bps
        );
        let price_impact = SlippageProtection::price_impact(expected, amount_out);

        // Fees are already consumed into accrued_fee_x in swap_x_for_y

        let creator_fee = utils::mul_div_u128(protocol_fee_val, CREATOR_REWARD_BPS as u128, 10000u128);
        let protocol_after_creator = protocol_fee_val - creator_fee;

        FeeDistributor::accrue_fees(
            fee_store,
            get_pool_id(pool),
            pool.creator,
            lp_fee_val,
            0u128,
            protocol_after_creator,
            0u128,
            creator_fee,
            0u128
        );

        let sender = tx_context::sender(ctx);
        transfer::public_transfer(coin_out, sender);

        event::emit(StableSwapExecuted {
            pool_id: get_pool_id(pool),
            token_in: type_name::into_string(type_name::get<X>()),
            token_out: type_name::into_string(type_name::get<Y>()),
            amount_in,
            amount_out,
            fee: lp_fee_val + protocol_fee_val,
            price_impact_bps: price_impact
        });
    }

    public entry fun swap_y_for_x_entry<X, Y>(
        pool: &mut StablePool<X, Y>,
        fee_store: &mut FeeDistributor::FeeStore,
        coin_in: Coin<Y>,
        min_out: u128,
        max_price_numer: u128,
        max_price_denom: u128,
        deadline_ms: u64,
        clock_ref: &Clock,
        ctx: &mut TxContext
    ) {
        let now = clock::timestamp_ms(clock_ref);
        SlippageProtection::check_deadline(now, deadline_ms);

        let amount_in = (coin::value(&coin_in) as u128);
        let reserve_x = (balance::value(&pool.balance_x) as u128);
        let reserve_y = (balance::value(&pool.balance_y) as u128);

        let (coin_out, lp_fee_val, protocol_fee_val) = swap_y_for_x(pool, coin_in, min_out, ctx);
        
        let amount_out = (coin::value(&coin_out) as u128);
        SlippageProtection::check_limit_price(amount_in, amount_out, max_price_numer, max_price_denom);

        let expected = SlippageProtection::calculate_expected_output(
            amount_in,
            reserve_y,
            reserve_x,
            pool.fee_bps
        );
        let price_impact = SlippageProtection::price_impact(expected, amount_out);

        // Fees are already consumed into accrued_fee_y in swap_y_for_x

        let creator_fee = utils::mul_div_u128(protocol_fee_val, CREATOR_REWARD_BPS as u128, 10000u128);
        let protocol_after_creator = protocol_fee_val - creator_fee;

        FeeDistributor::accrue_fees(
            fee_store,
            get_pool_id(pool),
            pool.creator,
            0u128,
            lp_fee_val,
            0u128,
            protocol_after_creator,
            0u128,
            creator_fee
        );

        let sender = tx_context::sender(ctx);
        transfer::public_transfer(coin_out, sender);

        event::emit(StableSwapExecuted {
            pool_id: get_pool_id(pool),
            token_in: type_name::into_string(type_name::get<Y>()),
            token_out: type_name::into_string(type_name::get<X>()),
            amount_in,
            amount_out,
            fee: lp_fee_val + protocol_fee_val,
            price_impact_bps: price_impact
        });
    }

    /// Withdraw accrued fees (for claiming).
    public fun withdraw_fees<X, Y>(
        pool: &mut StablePool<X, Y>,
        amount_x: u128,
        amount_y: u128,
        ctx: &mut TxContext
    ): (Coin<X>, Coin<Y>) {
        let fees_x = balance::value(&pool.accrued_fee_x) as u128;
        let fees_y = balance::value(&pool.accrued_fee_y) as u128;
        assert!(fees_x >= amount_x && fees_y >= amount_y, E_INSUFFICIENT_OUTPUT);

        let coin_x = coin::take(&mut pool.accrued_fee_x, (amount_x as u64), ctx);
        let coin_y = coin::take(&mut pool.accrued_fee_y, (amount_y as u64), ctx);
        
        (coin_x, coin_y)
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

    public fun get_pool_id<X, Y>(pool: &StablePool<X, Y>): address {
        object::uid_to_address(&pool.id)
    }

    public fun get_creator<X, Y>(pool: &StablePool<X, Y>): address {
        pool.creator
    }

    public fun get_reserves<X, Y>(pool: &StablePool<X, Y>): (u128, u128) {
        (
            (balance::value(&pool.balance_x) as u128), 
            (balance::value(&pool.balance_y) as u128)
        )
    }

    public fun get_total_lp<X, Y>(pool: &StablePool<X, Y>): u128 {
        pool.total_lp
    }

    public fun get_amp<X, Y>(pool: &StablePool<X, Y>): u128 {
        pool.amp
    }

    public fun get_d<X, Y>(pool: &StablePool<X, Y>): u128 {
        get_d_two(
            (balance::value(&pool.balance_x) as u128), 
            (balance::value(&pool.balance_y) as u128), 
            pool.amp
        )
    }

    public fun share_pool<X, Y>(pool: StablePool<X, Y>) {
        transfer::share_object(pool);
    }
}
