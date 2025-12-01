import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { SUI_CONFIG, MODULES } from '../../config/constants';
import { getFullFunctionName } from '../sui';

export class LiquidityPool {
    /**
     * Swap Token X for Token Y
     * Matches: AMM::swap_x_for_y
     */
    static swapXForY(params: {
        poolId: string;
        coinInIds: string[];
        amountIn: string | number | bigint;
        minOut: string | number | bigint;
        maxPriceNumer: string | number | bigint;
        maxPriceDenom: string | number | bigint;
        deadlineMs: string | number | bigint;
        tokenXType: string;
        tokenYType: string;
    }): Transaction {
        const tx = new Transaction();

        // Merge coins if needed
        const primaryCoin = tx.object(params.coinInIds[0]);
        if (params.coinInIds.length > 1) {
            tx.mergeCoins(primaryCoin, params.coinInIds.slice(1).map(id => tx.object(id)));
        }

        // Create Coin<X> input
        const [coinIn] = tx.splitCoins(primaryCoin, [tx.pure.u64(params.amountIn)]);

        tx.moveCall({
            target: getFullFunctionName(MODULES.AMM, 'swap_x_for_y') as `${string}::${string}::${string}`,
            typeArguments: [params.tokenXType, params.tokenYType],
            arguments: [
                tx.object(params.poolId),
                tx.object(SUI_CONFIG.feeStoreId!),
                coinIn,
                tx.pure(bcs.U128.serialize(params.minOut.toString())),
                tx.pure(bcs.U128.serialize(params.maxPriceNumer.toString())),
                tx.pure(bcs.U128.serialize(params.maxPriceDenom.toString())),
                tx.pure(bcs.U64.serialize(params.deadlineMs.toString())),
                tx.object(SUI_CONFIG.clockId),
            ],
        });

        return tx;
    }

    /**
     * Swap Token Y for Token X
     * Matches: AMM::swap_y_for_x
     */
    static swapYForX(params: {
        poolId: string;
        coinInIds: string[];
        amountIn: string | number | bigint;
        minOut: string | number | bigint;
        maxPriceNumer: string | number | bigint;
        maxPriceDenom: string | number | bigint;
        deadlineMs: string | number | bigint;
        tokenXType: string;
        tokenYType: string;
    }): Transaction {
        const tx = new Transaction();

        // Merge coins if needed
        const primaryCoin = tx.object(params.coinInIds[0]);
        if (params.coinInIds.length > 1) {
            tx.mergeCoins(primaryCoin, params.coinInIds.slice(1).map(id => tx.object(id)));
        }

        // Create Coin<Y> input
        const [coinIn] = tx.splitCoins(primaryCoin, [tx.pure.u64(params.amountIn)]);

        tx.moveCall({
            target: getFullFunctionName(MODULES.AMM, 'swap_y_for_x') as `${string}::${string}::${string}`,
            typeArguments: [params.tokenXType, params.tokenYType],
            arguments: [
                tx.object(params.poolId),
                tx.object(SUI_CONFIG.feeStoreId!),
                coinIn,
                tx.pure(bcs.U128.serialize(params.minOut.toString())),
                tx.pure(bcs.U128.serialize(params.maxPriceNumer.toString())),
                tx.pure(bcs.U128.serialize(params.maxPriceDenom.toString())),
                tx.pure(bcs.U64.serialize(params.deadlineMs.toString())),
                tx.object(SUI_CONFIG.clockId),
            ],
        });

        return tx;
    }

    /**
     * Add liquidity and mint a new NFT position
     * Matches: AMM::add_liquidity_with_nft
     */
    static addLiquidityWithNFT(params: {
        poolId: string;
        coinXIds: string[];
        coinYIds: string[];
        amountX: string | number | bigint;
        amountY: string | number | bigint;
        metadata: string;
        tokenXType: string;
        tokenYType: string;
    }): Transaction {
        const tx = new Transaction();
        const metadataBytes = new TextEncoder().encode(params.metadata);

        // Merge and split Coin X
        const primaryCoinX = tx.object(params.coinXIds[0]);
        if (params.coinXIds.length > 1) {
            tx.mergeCoins(primaryCoinX, params.coinXIds.slice(1).map(id => tx.object(id)));
        }
        const [coinX] = tx.splitCoins(primaryCoinX, [tx.pure.u64(params.amountX)]);

        // Merge and split Coin Y
        const primaryCoinY = tx.object(params.coinYIds[0]);
        if (params.coinYIds.length > 1) {
            tx.mergeCoins(primaryCoinY, params.coinYIds.slice(1).map(id => tx.object(id)));
        }
        const [coinY] = tx.splitCoins(primaryCoinY, [tx.pure.u64(params.amountY)]);

        tx.moveCall({
            target: getFullFunctionName(MODULES.AMM, 'add_liquidity_with_nft') as `${string}::${string}::${string}`,
            typeArguments: [params.tokenXType, params.tokenYType],
            arguments: [
                tx.object(params.poolId),
                tx.object(SUI_CONFIG.nftStoreId!),
                coinX,
                coinY,
                tx.pure(bcs.vector(bcs.U8).serialize(Array.from(metadataBytes))),
            ],
        });

        return tx;
    }

    /**
     * Add liquidity to an existing NFT position
     * Matches: AMM::add_liquidity_to_position
     */
    static addLiquidityToPosition(params: {
        poolId: string;
        positionId: string;
        coinXIds: string[];
        coinYIds: string[];
        amountX: string | number | bigint;
        amountY: string | number | bigint;
        tokenXType: string;
        tokenYType: string;
    }): Transaction {
        const tx = new Transaction();

        // Merge and split Coin X
        const primaryCoinX = tx.object(params.coinXIds[0]);
        if (params.coinXIds.length > 1) {
            tx.mergeCoins(primaryCoinX, params.coinXIds.slice(1).map(id => tx.object(id)));
        }
        const [coinX] = tx.splitCoins(primaryCoinX, [tx.pure.u64(params.amountX)]);

        // Merge and split Coin Y
        const primaryCoinY = tx.object(params.coinYIds[0]);
        if (params.coinYIds.length > 1) {
            tx.mergeCoins(primaryCoinY, params.coinYIds.slice(1).map(id => tx.object(id)));
        }
        const [coinY] = tx.splitCoins(primaryCoinY, [tx.pure.u64(params.amountY)]);

        tx.moveCall({
            target: getFullFunctionName(MODULES.AMM, 'add_liquidity_to_position') as `${string}::${string}::${string}`,
            typeArguments: [params.tokenXType, params.tokenYType],
            arguments: [
                tx.object(params.poolId),
                tx.object(params.positionId),
                coinX,
                coinY,
            ],
        });

        return tx;
    }

    /**
     * Remove liquidity from an NFT position
     * Matches: AMM::remove_liquidity_from_position
     */
    static removeLiquidity(params: {
        poolId: string;
        positionId: string;
        lpAmount: string | number | bigint;
        minX: string | number | bigint;
        minY: string | number | bigint;
        tokenXType: string;
        tokenYType: string;
    }): Transaction {
        const tx = new Transaction();

        tx.moveCall({
            target: getFullFunctionName(MODULES.AMM, 'remove_liquidity_from_position') as `${string}::${string}::${string}`,
            typeArguments: [params.tokenXType, params.tokenYType],
            arguments: [
                tx.object(params.poolId),
                tx.object(params.positionId),
                tx.pure(bcs.U128.serialize(params.lpAmount.toString())),
                tx.pure(bcs.U128.serialize(params.minX.toString())),
                tx.pure(bcs.U128.serialize(params.minY.toString())),
            ],
        });

        return tx;
    }
}
