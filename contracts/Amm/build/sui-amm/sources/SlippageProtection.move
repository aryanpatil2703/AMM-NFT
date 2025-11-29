module amm::SlippageProtection {
    /// Small utility module for slippage / deadline checks used by pools and AMM.
    const E_INSUFFICIENT_OUTPUT: u64 = 1;
    const E_DEADLINE_EXCEEDED: u64 = 2;
    const E_INVALID_PRICE_LIMIT: u64 = 3;

    /// Ensure the actual output meets the user's minimum expectation.
    public fun check_min_output(actual: u128, min_out: u128) {
        assert!(actual >= min_out, E_INSUFFICIENT_OUTPUT);
    }

    /// Check deadline (caller supplies current timestamp).
    /// If current > deadline, abort.
    public fun check_deadline(current: u64, deadline: u64) {
        assert!(current <= deadline, E_DEADLINE_EXCEEDED);
    }

    /// Limit-price check to ensure price does not exceed specified max.
    /// Ensures: (amount_in / amount_out) <= (max_price_numer / max_price_denom)
    /// Rewritten to avoid division: amount_in * max_price_denom <= max_price_numer * amount_out
    public fun check_limit_price(
        amount_in: u128,
        amount_out: u128,
        max_price_numer: u128,
        max_price_denom: u128
    ) {
        // require non-zero amount_out to avoid division-by-zero semantics
        assert!(amount_out > 0u128, E_INVALID_PRICE_LIMIT);
        let lhs = amount_in * max_price_denom;
        let rhs = max_price_numer * amount_out;
        assert!(lhs <= rhs, E_INVALID_PRICE_LIMIT);
    }

    /// Calculate price impact in basis points (bps)
    /// Returns the slippage as bps: (ideal_out - actual_out) * 10000 / ideal_out
    public fun price_impact(ideal_out: u128, actual_out: u128): u128 {
        if (ideal_out == 0u128) {
            return 0u128
        };
        let diff = if (ideal_out > actual_out) {
            ideal_out - actual_out
        } else {
            0u128
        };
        // bps = diff * 10000 / ideal_out
        (diff * 10000u128) / ideal_out
    }

    /// Calculate expected output given input and reserves (for slippage calculation)
    /// Uses constant product formula: output = (input_with_fee * reserve_out) / (reserve_in + input_with_fee)
    public fun calculate_expected_output(
        amount_in: u128,
        reserve_in: u128,
        reserve_out: u128,
        fee_bps: u64
    ): u128 {
        if (reserve_in == 0u128 || reserve_out == 0u128) {
            return 0u128
        };
        // "Ideal" output with no price impact assumes linear pricing at current spot
        // spot price (without fees) = reserve_out / reserve_in
        // ideal_out_no_fee = amount_in * reserve_out / reserve_in
        // apply fee afterwards to reflect net tokens user would receive absent slippage
        let ideal_no_fee = (amount_in * reserve_out) / reserve_in;
        let fee_numer = 10000u128 - (fee_bps as u128);
        (ideal_no_fee * fee_numer) / 10000u128
    }
}
