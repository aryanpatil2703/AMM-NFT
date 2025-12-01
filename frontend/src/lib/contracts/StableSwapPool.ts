import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { SUI_CONFIG, MODULES } from '../../config/constants';
import { getFullFunctionName } from '../sui';

export class StableSwapPool {
    /**
     * Swap Token X for Token Y (Stable)
     * Matches: StableSwapPool::swap_x_for_y_entry
     */
    static swapXForY(params: {
        poolId: string;
        amountIn: string | number | bigint;
        minOut: string | number | bigint;
        maxPriceNumer: string | number | bigint;
        maxPriceDenom: string | number | bigint;
        deadlineMs: string | number | bigint;
    }): Transaction {
        const tx = new Transaction();

        tx.moveCall({
            target: getFullFunctionName(MODULES.STABLE_SWAP_POOL, 'swap_x_for_y_entry') as `${string}::${string}::${string}`,
            arguments: [
                tx.object(params.poolId),
                tx.object(SUI_CONFIG.feeStoreId!),
                tx.pure(bcs.U128.serialize(params.amountIn.toString())),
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
     * Add liquidity to StableSwap pool with NFT
     * Matches: AMM::add_liquidity_with_nft_stable
     */
    static addLiquidityWithNFT(params: {
        poolId: string;
        amountX: string | number | bigint;
        amountY: string | number | bigint;
        metadata: string;
    }): Transaction {
        const tx = new Transaction();
        const metadataBytes = new TextEncoder().encode(params.metadata);

        tx.moveCall({
            target: getFullFunctionName(MODULES.AMM, 'add_liquidity_with_nft_stable') as `${string}::${string}::${string}`,
            arguments: [
                tx.object(params.poolId),
                tx.object(SUI_CONFIG.nftStoreId!),
                tx.pure(bcs.U128.serialize(params.amountX.toString())),
                tx.pure(bcs.U128.serialize(params.amountY.toString())),
                tx.pure(bcs.vector(bcs.U8).serialize(Array.from(metadataBytes))),
            ],
        });

        return tx;
    }
}
