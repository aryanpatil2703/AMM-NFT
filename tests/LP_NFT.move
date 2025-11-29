// ===============================
// UNIT TESTS — LP NFT
// ===============================

module 0xAMM::lp_position_nft_tests {
    use std::debug;
    use 0xAMM::lp_position_nft;

    #[test]
    fun test_mint_burn_nft() {
        let id = lp_position_nft::mint_for_test(@0xA, 1000u128);
        let pos = lp_position_nft::get_position_for_test(@0xA, id);
        debug::assert(pos.lp_amount == 1000u128, 100);

        lp_position_nft::burn_for_test(@0xA, id);
    }
}
