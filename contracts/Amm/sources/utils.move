module 0xA11CE::utils {
    /// floor(a * b / c) – no overflow protection (fine for hackathon if you keep numbers sane)
    public fun mul_div_u128(a: u128, b: u128, c: u128): u128 {
        (a * b) / c
    }

    /// Integer sqrt using Babylonian method
    public fun integer_sqrt_u128(x: u128): u128 {
        if (x == 0u128) {
            return 0u128
        };
        let mut z = x;
        let mut y = (x + 1u128) / 2u128;
        while (y < z) {
            z = y;
            y = (x / y + y) / 2u128;
        };
        z
    }
}

