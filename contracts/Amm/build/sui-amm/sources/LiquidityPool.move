#[allow(deprecated_usage)]
module amm::LiquidityPool {
    use std::vector;
    use sui::object::{Self, UID};
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use sui::event;
    use sui::clock::{Self as clock, Clock};
    use sui::balance::{Self, Balance};
    use sui::coin::{Self, Coin};
    use amm::utils;
    use amm::SlippageProtection;
    use amm::FeeDistributor;
    use std::ascii::{Self, String};
    use std::type_name::{Self, TypeName};

    // Pool resource
    public struct Pool<phantom X, phantom Y> has key, store {
        id: UID,
        balance_x: Balance<X>,
        balance_y: Balance<Y>,
        total_lp: u128,
        fee_bps: u64,         // e.g. 30 => 0.30%
        protocol_fee_share_bps: u64, // part of fee that goes to protocol (bps of fee), e.g. 500 = 5% of fee
        accrued_fee_x: Balance<X>,
        accrued_fee_y: Balance<Y>,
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
        token_in: String,
        token_out: String,
        amount_in: u128,
        amount_out: u128,
        fee: u128,
        price_impact_bps: u128,
    }

    const EZERO_LP_SUPPLY: u64 = 1;
    const EINSUFFICIENT_OUTPUT: u64 = 2;
    const EINVALID_RATIO: u64 = 3;

    public fun new<X, Y>(fee_bps: u64, ctx: &mut TxContext): Pool<X, Y> {
        Pool {
            id: object::new(ctx),
            balance_x: balance::zero(),
            balance_y: balance::zero(),
            total_lp: 0u128,
            fee_bps,
            protocol_fee_share_bps: 500u64,
            accrued_fee_x: balance::zero(),
            accrued_fee_y: balance::zero(),
            creator: tx_context::sender(ctx),
        }
    }

    /// Add liquidity. Returns LP minted.
    public fun add_liquidity<X, Y>(
        pool: &mut Pool<X, Y>, 
        coin_x: Coin<X>, 
        coin_y: Coin<Y>
    ): u128 {
        let amount_x = (coin::value(&coin_x) as u128);
        let amount_y = (coin::value(&coin_y) as u128);

        // If pool is empty, initial LP minted = floor(sqrt(amount_x * amount_y))
        let minted = if (pool.total_lp == 0u128) {
            let minted = utils::integer_sqrt_u128(amount_x * amount_y);
            pool.total_lp = pool.total_lp + minted;
            minted
        } else {
            // enforce ratio: amount_y ~= amount_x * reserve_y / reserve_x (±0.5% tolerance)
            let reserve_x = (balance::value(&pool.balance_x) as u128);
            let reserve_y = (balance::value(&pool.balance_y) as u128);
            
            let required_y = utils::mul_div_u128(amount_x, reserve_y, reserve_x);
            let ok = approx_equal_u128(required_y, amount_y, 50u64); // tolerance in bps (0.5% = 50 bps)
            assert!(ok, EINVALID_RATIO);
            
            let minted = utils::mul_div_u128(amount_x, pool.total_lp, reserve_x);
            pool.total_lp = pool.total_lp + minted;
            minted
        };

        balance::join(&mut pool.balance_x, coin::into_balance(coin_x));
        balance::join(&mut pool.balance_y, coin::into_balance(coin_y));

        minted
    }

    /// Entry function for adding liquidity with event emission
    public entry fun add_liquidity_entry<X, Y>(
        pool: &mut Pool<X, Y>,
        coin_x: Coin<X>,
        coin_y: Coin<Y>,
        ctx: &mut TxContext
    ) {
        let amount_x = (coin::value(&coin_x) as u128);
        let amount_y = (coin::value(&coin_y) as u128);
        
        let lp_minted = add_liquidity(pool, coin_x, coin_y);
        
        event::emit(LiquidityAdded {
            pool_id: object::uid_to_address(&pool.id),
            amount_x,
            amount_y,
            lp_minted
        });
    }

    /// Remove liquidity. Returns (Coin<X>, Coin<Y>)
    public fun remove_liquidity<X, Y>(
        pool: &mut Pool<X, Y>, 
        lp_amount: u128, 
        ctx: &mut TxContext
    ): (Coin<X>, Coin<Y>) {
        assert!(pool.total_lp > 0u128, EZERO_LP_SUPPLY);
        
        let reserve_x = (balance::value(&pool.balance_x) as u128);
        let reserve_y = (balance::value(&pool.balance_y) as u128);

        let amount_x = utils::mul_div_u128(lp_amount, reserve_x, pool.total_lp);
        let amount_y = utils::mul_div_u128(lp_amount, reserve_y, pool.total_lp);
        
        pool.total_lp = pool.total_lp - lp_amount;

        let coin_x = coin::take(&mut pool.balance_x, (amount_x as u64), ctx);
        let coin_y = coin::take(&mut pool.balance_y, (amount_y as u64), ctx);

        (coin_x, coin_y)
    }

    /// Entry function for removing liquidity with event emission
    public entry fun remove_liquidity_entry<X, Y>(
        pool: &mut Pool<X, Y>,
        lp_amount: u128,
        min_x: u128,
        min_y: u128,
        ctx: &mut TxContext
    ) {
        let (coin_x, coin_y) = remove_liquidity(pool, lp_amount, ctx);
        let amount_x = (coin::value(&coin_x) as u128);
        let amount_y = (coin::value(&coin_y) as u128);

        SlippageProtection::check_min_output(amount_x, min_x);
        SlippageProtection::check_min_output(amount_y, min_y);
        
        let sender = tx_context::sender(ctx);
        transfer::public_transfer(coin_x, sender);
        transfer::public_transfer(coin_y, sender);

        event::emit(LiquidityRemoved {
            pool_id: object::uid_to_address(&pool.id),
            lp_burned: lp_amount,
            amount_x,
            amount_y
        });
    }

    /// Swap input X for output Y. Returns (Coin<Y>, fee_lp, fee_protocol)
    public fun swap_x_for_y<X, Y>(
        pool: &mut Pool<X, Y>, 
        coin_in: Coin<X>, 
        min_out: u128,
        ctx: &mut TxContext
    ): (Coin<Y>, u128, u128) {
        let amount_in = (coin::value(&coin_in) as u128);
        
        // Apply fee
        let fee_numer = 10000u128 - (pool.fee_bps as u128);
        let input_with_fee = (amount_in * fee_numer) / 10000u128;

        let reserve_x = (balance::value(&pool.balance_x) as u128);
        let reserve_y = (balance::value(&pool.balance_y) as u128);

        let numerator = input_with_fee * reserve_y;
        let denominator = reserve_x + input_with_fee;
        let output = numerator / denominator;

        assert!(output >= min_out, EINSUFFICIENT_OUTPUT);

        // Update reserves: add full input to balance_x, subtract output from balance_y
        balance::join(&mut pool.balance_x, coin::into_balance(coin_in));
        let coin_out = coin::take(&mut pool.balance_y, (output as u64), ctx);

        // Compute fee amount
        let fee_amount = amount_in - input_with_fee;
        // Protocol share
        let protocol_share = utils::mul_div_u128(fee_amount, pool.protocol_fee_share_bps as u128, 10000u128);
        let lp_share = fee_amount - protocol_share;

        // Extract fees from balance_x to accrued_fee_x
        let lp_fee_coin = coin::take(&mut pool.balance_x, (lp_share as u64), ctx);
        let protocol_fee_coin = coin::take(&mut pool.balance_x, (protocol_share as u64), ctx);
        
        balance::join(&mut pool.accrued_fee_x, coin::into_balance(lp_fee_coin));
        balance::join(&mut pool.accrued_fee_x, coin::into_balance(protocol_fee_coin)); // TODO: Separate protocol fee

        (coin_out, lp_share, protocol_share)
    }

    /// Entry function for swapping X for Y with event emission
    public entry fun swap_x_for_y_entry<X, Y>(
        pool: &mut Pool<X, Y>,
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

        let expected = SlippageProtection::calculate_expected_output(
            amount_in,
            reserve_x,
            reserve_y,
            pool.fee_bps
        );

        let (coin_out, lp_fee_val, protocol_fee_val) = swap_x_for_y(pool, coin_in, min_out, ctx);
        
        let amount_out = (coin::value(&coin_out) as u128);
        SlippageProtection::check_limit_price(amount_in, amount_out, max_price_numer, max_price_denom);
        let price_impact = SlippageProtection::price_impact(expected, amount_out);

        // Handle Fees Bookkeeping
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
        
        event::emit(SwapExecuted {
            pool_id: object::uid_to_address(&pool.id),
            token_in: type_name::into_string(type_name::get<X>()),
            token_out: type_name::into_string(type_name::get<Y>()),
            amount_in,
            amount_out,
            fee: lp_fee_val + protocol_fee_val,
            price_impact_bps: price_impact
        });
    }

    /// Swap input Y for output X. Returns (Coin<X>, fee_lp, fee_protocol)
    public fun swap_y_for_x<X, Y>(
        pool: &mut Pool<X, Y>, 
        coin_in: Coin<Y>, 
        min_out: u128,
        ctx: &mut TxContext
    ): (Coin<X>, u128, u128) {
        let amount_in = (coin::value(&coin_in) as u128);
        
        let fee_numer = 10000u128 - (pool.fee_bps as u128);
        let input_with_fee = (amount_in * fee_numer) / 10000u128;

        let reserve_x = (balance::value(&pool.balance_x) as u128);
        let reserve_y = (balance::value(&pool.balance_y) as u128);

        let numerator = input_with_fee * reserve_x;
        let denominator = reserve_y + input_with_fee;
        let output = numerator / denominator;

        assert!(output >= min_out, EINSUFFICIENT_OUTPUT);

        balance::join(&mut pool.balance_y, coin::into_balance(coin_in));
        let coin_out = coin::take(&mut pool.balance_x, (output as u64), ctx);

        let fee_amount = amount_in - input_with_fee;
        let protocol_share = utils::mul_div_u128(fee_amount, pool.protocol_fee_share_bps as u128, 10000u128);
        let lp_share = fee_amount - protocol_share;

        let lp_fee_coin = coin::take(&mut pool.balance_y, (lp_share as u64), ctx);
        let protocol_fee_coin = coin::take(&mut pool.balance_y, (protocol_share as u64), ctx);

        balance::join(&mut pool.accrued_fee_y, coin::into_balance(lp_fee_coin));
        balance::join(&mut pool.accrued_fee_y, coin::into_balance(protocol_fee_coin)); // TODO: Separate protocol fee

        (coin_out, lp_share, protocol_share)
    }

    public entry fun swap_y_for_x_entry<X, Y>(
        pool: &mut Pool<X, Y>,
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

        let expected = SlippageProtection::calculate_expected_output(
            amount_in,
            reserve_y,
            reserve_x,
            pool.fee_bps
        );

        let (coin_out, lp_fee_val, protocol_fee_val) = swap_y_for_x(pool, coin_in, min_out, ctx);
        
        let amount_out = (coin::value(&coin_out) as u128);
        SlippageProtection::check_limit_price(amount_in, amount_out, max_price_numer, max_price_denom);
        let price_impact = SlippageProtection::price_impact(expected, amount_out);

        // Handle Fees Bookkeeping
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
        
        event::emit(SwapExecuted {
            pool_id: object::uid_to_address(&pool.id),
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
        pool: &mut Pool<X, Y>,
        amount_x: u128,
        amount_y: u128,
        ctx: &mut TxContext
    ): (Coin<X>, Coin<Y>) {
        // Ensure we have enough fees accrued
        let fees_x = balance::value(&pool.accrued_fee_x) as u128;
        let fees_y = balance::value(&pool.accrued_fee_y) as u128;
        assert!(fees_x >= amount_x && fees_y >= amount_y, EINSUFFICIENT_OUTPUT);

        let coin_x = coin::take(&mut pool.accrued_fee_x, (amount_x as u64), ctx);
        let coin_y = coin::take(&mut pool.accrued_fee_y, (amount_y as u64), ctx);
        
        (coin_x, coin_y)
    }

    // ------------------ Helper functions ------------------
    fun approx_equal_u128(expected: u128, actual: u128, tol_bps: u64): bool {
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
    public fun get_reserves<X, Y>(pool: &Pool<X, Y>): (u128, u128) {
        (
            (balance::value(&pool.balance_x) as u128), 
            (balance::value(&pool.balance_y) as u128)
        )
    }

    public fun get_total_lp<X, Y>(pool: &Pool<X, Y>): u128 {
        pool.total_lp
    }

    public fun get_pool_id<X, Y>(pool: &Pool<X, Y>): address {
        object::uid_to_address(&pool.id)
    }

    public fun share_pool<X, Y>(pool: Pool<X, Y>) {
        transfer::share_object(pool);
    }
}
