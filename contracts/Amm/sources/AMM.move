module amm::AMM {
    use sui::tx_context::{Self, TxContext};
    use sui::event;
    use sui::clock::Clock;
    use sui::object;
    use sui::transfer;
    use sui::coin::{Self, Coin};
    use sui::balance::{Self};

    use amm::LiquidityPool;
    use amm::StableSwapPool;
    use amm::LPPositionNFT;
    use amm::FeeDistributor;
    use amm::SlippageProtection;

    /// Event emitted when LP position NFT is minted
    public struct LPPositionMinted has copy, drop {
        position_id: address,
        pool_id: address,
        lp_amount: u128,
        amount_x: u128,
        amount_y: u128,
    }

    /// Event emitted when fees are claimed
    public struct FeesClaimed has copy, drop {
        position_id: address,
        pool_id: address,
        fee_x: u128,
        fee_y: u128,
    }

    /// Event emitted when fees are auto-compounded
    public struct FeesAutoCompounded has copy, drop {
        position_id: address,
        pool_id: address,
        fee_x_compounded: u128,
        fee_y_compounded: u128,
        lp_minted: u128,
    }

    // ---------------- StableSwap + NFT Wrappers ----------------

    /// Add liquidity to a StableSwap pool and mint an LP Position NFT
    public entry fun add_liquidity_with_nft_stable<X, Y>(
        pool: &mut StableSwapPool::StablePool<X, Y>,
        nft_store: &mut LPPositionNFT::NFTStore,
        coin_x: Coin<X>,
        coin_y: Coin<Y>,
        metadata: vector<u8>,
        ctx: &mut TxContext
    ) {
        let amount_x = (coin::value(&coin_x) as u128);
        let amount_y = (coin::value(&coin_y) as u128);

        let lp_minted = StableSwapPool::add_liquidity(pool, coin_x, coin_y);

        let pool_addr = StableSwapPool::get_pool_id(pool);
        let position = LPPositionNFT::mint(
            nft_store,
            pool_addr,
            lp_minted,
            amount_x,
            amount_y,
            metadata,
            ctx
        );

        let position_id = LPPositionNFT::get_position_id(&position);
        LPPositionNFT::transfer_position(position, tx_context::sender(ctx));

        event::emit(LPPositionMinted {
            position_id,
            pool_id: pool_addr,
            lp_amount: lp_minted,
            amount_x,
            amount_y
        });
    }

    /// Add liquidity to an existing StableSwap LP position
    public entry fun add_liquidity_to_position_stable<X, Y>(
        pool: &mut StableSwapPool::StablePool<X, Y>,
        position: &mut LPPositionNFT::LPPosition,
        coin_x: Coin<X>,
        coin_y: Coin<Y>,
        ctx: &mut TxContext
    ) {
        let amount_x = (coin::value(&coin_x) as u128);
        let amount_y = (coin::value(&coin_y) as u128);

        let lp_minted = StableSwapPool::add_liquidity(pool, coin_x, coin_y);
        LPPositionNFT::update_position_add(position, lp_minted, 0u128, 0u128);
        LPPositionNFT::update_initial_deposit(position, amount_x, amount_y);
    }

    /// Remove liquidity from a StableSwap LP position with min output checks
    public entry fun remove_liquidity_from_position_stable<X, Y>(
        pool: &mut StableSwapPool::StablePool<X, Y>,
        position: &mut LPPositionNFT::LPPosition,
        lp_amount: u128,
        min_x: u128,
        min_y: u128,
        ctx: &mut TxContext
    ) {
        let (coin_x, coin_y) = StableSwapPool::remove_liquidity(pool, lp_amount, ctx);
        let amount_x = (coin::value(&coin_x) as u128);
        let amount_y = (coin::value(&coin_y) as u128);

        SlippageProtection::check_min_output(amount_x, min_x);
        SlippageProtection::check_min_output(amount_y, min_y);
        
        let sender = tx_context::sender(ctx);
        transfer::public_transfer(coin_x, sender);
        transfer::public_transfer(coin_y, sender);

        LPPositionNFT::update_position_remove(position, lp_amount, 0u128, 0u128);
        // Caller may burn the NFT if position.lp_amount == 0
    }

    /// Auto-compound fees for a StableSwap LP position
    public entry fun auto_compound_fees_for_position_stable<X, Y>(
        fee_store: &mut FeeDistributor::FeeStore,
        position: &mut LPPositionNFT::LPPosition,
        pool: &mut StableSwapPool::StablePool<X, Y>,
        ctx: &mut TxContext
    ) {
        let pool_id = LPPositionNFT::get_pool_id(position);
        let lp_amount = LPPositionNFT::get_lp_amount(position);
        let total_lp = StableSwapPool::get_total_lp(pool);

        let (fee_x, fee_y) = FeeDistributor::auto_compound_lp_fees(
            fee_store,
            pool_id,
            lp_amount,
            total_lp
        );

        if (fee_x > 0u128 && fee_y > 0u128) {
            let (coin_x, coin_y) = StableSwapPool::withdraw_fees(pool, fee_x, fee_y, ctx);
            
            let lp_minted = StableSwapPool::add_liquidity(pool, coin_x, coin_y);

            LPPositionNFT::update_position_add(position, lp_minted, 0u128, 0u128);
            LPPositionNFT::update_initial_deposit(position, fee_x, fee_y);

            event::emit(FeesAutoCompounded {
                position_id: LPPositionNFT::get_position_id(position),
                pool_id,
                fee_x_compounded: fee_x,
                fee_y_compounded: fee_y,
                lp_minted
            });
        };
    }

    //
    // Add liquidity + mint an LP Position NFT (high-level convenience)
    //
    public entry fun add_liquidity_with_nft<X, Y>(
        pool: &mut LiquidityPool::Pool<X, Y>,
        nft_store: &mut LPPositionNFT::NFTStore,
        coin_x: Coin<X>,
        coin_y: Coin<Y>,
        metadata: vector<u8>,
        ctx: &mut TxContext
    ) {
        let amount_x = (coin::value(&coin_x) as u128);
        let amount_y = (coin::value(&coin_y) as u128);

        let lp_minted = LiquidityPool::add_liquidity(pool, coin_x, coin_y);

        let pool_addr = LiquidityPool::get_pool_id(pool);
        let position = LPPositionNFT::mint(
            nft_store,
            pool_addr,
            lp_minted,
            amount_x,
            amount_y,
            metadata,
            ctx
        );

        let position_id = LPPositionNFT::get_position_id(&position);
        // transfer position NFT to caller (tx_context::sender)
        LPPositionNFT::transfer_position(position, tx_context::sender(ctx));

        event::emit(LPPositionMinted {
            position_id,
            pool_id: pool_addr,
            lp_amount: lp_minted,
            amount_x,
            amount_y
        });
    }

    //
    // Add liquidity to an existing position
    //
    public entry fun add_liquidity_to_position<X, Y>(
        pool: &mut LiquidityPool::Pool<X, Y>,
        position: &mut LPPositionNFT::LPPosition,
        coin_x: Coin<X>,
        coin_y: Coin<Y>,
        ctx: &mut TxContext
    ) {
        let amount_x = (coin::value(&coin_x) as u128);
        let amount_y = (coin::value(&coin_y) as u128);

        let lp_minted = LiquidityPool::add_liquidity(pool, coin_x, coin_y);
        LPPositionNFT::update_position_add(position, lp_minted, 0u128, 0u128);
        LPPositionNFT::update_initial_deposit(position, amount_x, amount_y);
    }

    //
    // Remove liquidity from a position and update NFT (burn must be handled by caller)
    //
    public entry fun remove_liquidity_from_position<X, Y>(
        pool: &mut LiquidityPool::Pool<X, Y>,
        position: &mut LPPositionNFT::LPPosition,
        lp_amount: u128,
        min_x: u128,
        min_y: u128,
        ctx: &mut TxContext
    ) {
        let (coin_x, coin_y) = LiquidityPool::remove_liquidity(pool, lp_amount, ctx);
        let amount_x = (coin::value(&coin_x) as u128);
        let amount_y = (coin::value(&coin_y) as u128);

        SlippageProtection::check_min_output(amount_x, min_x);
        SlippageProtection::check_min_output(amount_y, min_y);
        
        let sender = tx_context::sender(ctx);
        transfer::public_transfer(coin_x, sender);
        transfer::public_transfer(coin_y, sender);

        LPPositionNFT::update_position_remove(position, lp_amount, 0u128, 0u128);

        // Caller can burn if position.lp_amount == 0
    }

    //
    // Claim fees for an LP position (reads LP position and pool, asks FeeDistributor to compute)
    //
    public entry fun claim_fees_for_position<X, Y>(
        fee_store: &mut FeeDistributor::FeeStore,
        position: &LPPositionNFT::LPPosition,
        pool: &mut LiquidityPool::Pool<X, Y>,
        ctx: &mut TxContext
    ) {
        let pool_id = LPPositionNFT::get_pool_id(position);
        let lp_amount = LPPositionNFT::get_lp_amount(position);
        let total_lp = LiquidityPool::get_total_lp(pool);

        let (fee_x, fee_y) = FeeDistributor::claim_lp_fees(
            fee_store,
            pool_id,
            lp_amount,
            total_lp
        );

        event::emit(FeesClaimed {
            position_id: LPPositionNFT::get_position_id(position),
            pool_id,
            fee_x,
            fee_y
        });

        // Withdraw coins from pool and transfer to user
        let (coin_x, coin_y) = LiquidityPool::withdraw_fees(pool, fee_x, fee_y, ctx);
        let sender = tx_context::sender(ctx);
        transfer::public_transfer(coin_x, sender);
        transfer::public_transfer(coin_y, sender);
    }

    /// Auto-compound fees for a position: claim fees and immediately reinvest them as liquidity
    /// This increases the LP position size without requiring manual reinvestment
    public entry fun auto_compound_fees_for_position<X, Y>(
        fee_store: &mut FeeDistributor::FeeStore,
        position: &mut LPPositionNFT::LPPosition,
        pool: &mut LiquidityPool::Pool<X, Y>,
        ctx: &mut TxContext
    ) {
        let pool_id = LPPositionNFT::get_pool_id(position);
        let lp_amount = LPPositionNFT::get_lp_amount(position);
        let total_lp = LiquidityPool::get_total_lp(pool);

        // Claim fees via auto-compound (updates bookkeeping)
        let (fee_x, fee_y) = FeeDistributor::auto_compound_lp_fees(
            fee_store,
            pool_id,
            lp_amount,
            total_lp
        );

        // If there are fees to compound, withdraw them as coins and add back as liquidity
        if (fee_x > 0u128 && fee_y > 0u128) {
            let (coin_x, coin_y) = LiquidityPool::withdraw_fees(pool, fee_x, fee_y, ctx);
            
            let lp_minted = LiquidityPool::add_liquidity(pool, coin_x, coin_y);
            
            // Update position with the newly minted LP tokens
            LPPositionNFT::update_position_add(position, lp_minted, 0u128, 0u128);
            LPPositionNFT::update_initial_deposit(position, fee_x, fee_y);

            event::emit(FeesAutoCompounded {
                position_id: LPPositionNFT::get_position_id(position),
                pool_id,
                fee_x_compounded: fee_x,
                fee_y_compounded: fee_y,
                lp_minted
            });
        };
    }

    //
    // Swap wrappers
    //
    
    public entry fun swap_x_for_y<X, Y>(
        pool: &mut LiquidityPool::Pool<X, Y>,
        fee_store: &mut FeeDistributor::FeeStore,
        coin_in: Coin<X>,
        min_out: u128,
        max_price_numer: u128,
        max_price_denom: u128,
        deadline_ms: u64,
        clock_ref: &Clock,
        ctx: &mut TxContext
    ) {
        LiquidityPool::swap_x_for_y_entry(
            pool,
            fee_store,
            coin_in,
            min_out,
            max_price_numer,
            max_price_denom,
            deadline_ms,
            clock_ref,
            ctx
        );
    }

    public entry fun swap_y_for_x<X, Y>(
        pool: &mut LiquidityPool::Pool<X, Y>,
        fee_store: &mut FeeDistributor::FeeStore,
        coin_in: Coin<Y>,
        min_out: u128,
        max_price_numer: u128,
        max_price_denom: u128,
        deadline_ms: u64,
        clock_ref: &Clock,
        ctx: &mut TxContext
    ) {
        LiquidityPool::swap_y_for_x_entry(
            pool,
            fee_store,
            coin_in,
            min_out,
            max_price_numer,
            max_price_denom,
            deadline_ms,
            clock_ref,
            ctx
        );
    }

    //
    // Utility: read position metrics (value + impermanent loss)
    //
    public fun get_position_metrics<X, Y>(
        position: &LPPositionNFT::LPPosition,
        pool: &LiquidityPool::Pool<X, Y>
    ): (u128, u128, u128) {
        let (reserve_x, reserve_y) = LiquidityPool::get_reserves(pool);
        let total_lp = LiquidityPool::get_total_lp(pool);

        let (current_x, current_y) = LPPositionNFT::calculate_position_value(
            position,
            reserve_x,
            reserve_y,
            total_lp
        );

        let price_ratio = if (reserve_y == 0u128) {
            0u128
        } else {
            (reserve_x * 1000000000000000000u128) / reserve_y
        };

        let il_bps = LPPositionNFT::calculate_impermanent_loss(
            position,
            current_x,
            current_y,
            price_ratio
        );

        (current_x, current_y, il_bps)
    }
}
