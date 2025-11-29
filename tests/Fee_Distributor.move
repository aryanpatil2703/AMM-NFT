// ===============================
// UNIT TESTS — Fee Distributor
// ===============================


module 0xAMM::fee_distributor_tests {
    use std::debug;
    use 0xAMM::fee_distributor;


    #[test]
    fun test_fee_claim() {
        let mut store = fee_distributor::init_for_test();
        fee_distributor::accrue_fees_for_test(&mut store, 1, 1000u128, 500u128);
        let (x,y) = fee_distributor::claim_fees_for_test(&mut store, 1, 50u128, 100u128);
        debug::assert(x == 500u128, 100);
        debug::assert(y == 250u128, 101);
    }
}