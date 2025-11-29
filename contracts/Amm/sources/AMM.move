module 0xA11CE::AMM {
    use sui::object;
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use sui::event;
    use sui::clock::Clock;
    use 0xA11CE::LiquidityPool;
    use 0xA11CE::LPPositionNFT;
    use 0xA11CE::FeeDistributor;
    use 0xA11CE::SlippageProtection;
    use 0xA11CE::StableSwapPool;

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

    /// Add liquidity to a pool and mint an LP position NFT
    /// This is a convenience function that combines pool operations with NFT minting
    public entry fun add_liquidity_with_nft(
        pool: &mut LiquidityPool::Pool,
        nft_store: &mut LPPositionNFT::NFTStore,
        amount_x: u128,
        amount_y: u128,
        metadata: vector<u8>,
        ctx: &mut TxContext
    ) {
        // Add liquidity to pool
        let lp_minted = LiquidityPool::add_liquidity(pool, amount_x, amount_y);
        
        // Mint LP position NFT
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
        
        // Get position ID before transferring  
        let position_id = LPPositionNFT::get_position_id(&position);
        LPPositionNFT::transfer_position(position, tx_context::sender(ctx));
        
        // Emit event
        event::emit(LPPositionMinted {
            position_id,
            pool_id: pool_addr,
            lp_amount: lp_minted,
            amount_x,
            amount_y
        });
    }

    /// Add additional liquidity to an existing position
    public entry fun add_liquidity_to_position(
        pool: &mut LiquidityPool::Pool,
        position: &mut LPPositionNFT::LPPosition,
        amount_x: u128,
        amount_y: u128,
        ctx: &mut TxContext
    ) {
        // Add liquidity to pool
        let lp_minted = LiquidityPool::add_liquidity(pool, amount_x, amount_y);
        
        // Update position
        LPPositionNFT::update_position_add(position, lp_minted, 0u128, 0u128);
        LPPositionNFT::update_initial_deposit(position, amount_x, amount_y);
    }

    /// Remove liquidity from a position and update or burn NFT
    public entry fun remove_liquidity_from_position(
        pool: &mut LiquidityPool::Pool,
        position: &mut LPPositionNFT::LPPosition,
        lp_amount: u128,
        min_x: u128,
        min_y: u128,
        ctx: &mut TxContext
    ) {
        // Remove liquidity from pool
        let (amount_x, amount_y) = LiquidityPool::remove_liquidity(pool, lp_amount);
        
        // Check slippage
        SlippageProtection::check_min_output(amount_x, min_x);
        SlippageProtection::check_min_output(amount_y, min_y);
        
        // Update position (subtract LP)
        LPPositionNFT::update_position_remove(position, lp_amount, 0u128, 0u128);
        
        // If position is fully withdrawn, burn NFT
        let remaining_lp = LPPositionNFT::get_lp_amount(position);
        if (remaining_lp == 0u128) {
            // Note: In Move, we can't move out of a mutable reference
            // The caller should check and burn separately
        };
    }

    /// Claim fees for an LP position
    public entry fun claim_fees_for_position(
        fee_store: &mut FeeDistributor::FeeStore,
        position: &LPPositionNFT::LPPosition,
        pool: &LiquidityPool::Pool,
        ctx: &mut TxContext
    ) {
        let pool_id = LPPositionNFT::get_pool_id(position);
        let lp_amount = LPPositionNFT::get_lp_amount(position);
        let total_lp = LiquidityPool::get_total_lp(pool);
        
        // Claim fees from distributor
        let (fee_x, fee_y) = FeeDistributor::claim_lp_fees(
            fee_store,
            pool_id,
            lp_amount,
            total_lp
        );
        
        // Update position with claimed fees (for tracking)
        // Note: In a real implementation, you'd transfer the actual tokens here
        // For now, we just emit an event
        
        event::emit(FeesClaimed {
            position_id: LPPositionNFT::get_position_id(position),
            pool_id,
            fee_x,
            fee_y
        });
    }

    /// Swap tokens with slippage protection
    public entry fun swap_with_protection(
        pool: &mut LiquidityPool::Pool,
        fee_store: &mut FeeDistributor::FeeStore,
        amount_in: u128,
        min_out: u128,
        max_price_numer: u128,
        max_price_denom: u128,
        deadline_ms: u64,
        clock_ref: &Clock,
        swap_x_for_y: bool,
        ctx: &mut TxContext
    ) {
        if (swap_x_for_y) {
            LiquidityPool::swap_x_for_y_entry(
                pool,
                fee_store,
                amount_in,
                min_out,
                max_price_numer,
                max_price_denom,
                deadline_ms,
                clock_ref,
                ctx
            );
        } else {
            LiquidityPool::swap_y_for_x_entry(
                pool,
                fee_store,
                amount_in,
                min_out,
                max_price_numer,
                max_price_denom,
                deadline_ms,
                clock_ref,
                ctx
            );
        };
    }

    /// Get position value and impermanent loss
    public fun get_position_metrics(
        position: &LPPositionNFT::LPPosition,
        pool: &LiquidityPool::Pool
    ): (u128, u128, u128) {
        let (reserve_x, reserve_y) = LiquidityPool::get_reserves(pool);
        let total_lp = LiquidityPool::get_total_lp(pool);
        
        // Calculate current position value
        let (current_x, current_y) = LPPositionNFT::calculate_position_value(
            position,
            reserve_x,
            reserve_y,
            total_lp
        );
        
        // Calculate price ratio (scaled by 1e18)
        let price_ratio = if (reserve_y == 0u128) {
            0u128
        } else {
            (reserve_x * 1000000000000000000u128) / reserve_y
        };
        
        // Calculate impermanent loss
        let il_bps = LPPositionNFT::calculate_impermanent_loss(
            position,
            current_x,
            current_y,
            price_ratio
        );
        
        (current_x, current_y, il_bps)
    }
}

