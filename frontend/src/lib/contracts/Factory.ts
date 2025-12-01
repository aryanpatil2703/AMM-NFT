import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { SUI_CONFIG, MODULES } from '../../config/constants';
import { getFullFunctionName } from '../sui';

export class Factory {
    /**
     * Create a new liquidity pool
     * Matches: PoolFactory::create_pool
     */
    static createPool(params: {
        tokenXType: string;
        tokenYType: string;
        coinXIds: string[];
        coinYIds: string[];
        feeBps: string | number | bigint;
        initialX: string | number | bigint;
        initialY: string | number | bigint;
    }): Transaction {
        const tx = new Transaction();

        // Handle Coin X
        let coinX;
        if (BigInt(params.initialX) === BigInt(0)) {
            coinX = tx.moveCall({
                target: '0x2::coin::zero',
                typeArguments: [params.tokenXType],
            });
        } else {
            const primaryCoinX = tx.object(params.coinXIds[0]);
            if (params.coinXIds.length > 1) {
                tx.mergeCoins(primaryCoinX, params.coinXIds.slice(1).map(id => tx.object(id)));
            }
            coinX = tx.splitCoins(primaryCoinX, [tx.pure.u64(params.initialX)])[0];
        }

        // Handle Coin Y
        let coinY;
        if (BigInt(params.initialY) === BigInt(0)) {
            coinY = tx.moveCall({
                target: '0x2::coin::zero',
                typeArguments: [params.tokenYType],
            });
        } else {
            const primaryCoinY = tx.object(params.coinYIds[0]);
            if (params.coinYIds.length > 1) {
                tx.mergeCoins(primaryCoinY, params.coinYIds.slice(1).map(id => tx.object(id)));
            }
            coinY = tx.splitCoins(primaryCoinY, [tx.pure.u64(params.initialY)])[0];
        }

        tx.moveCall({
            target: getFullFunctionName(MODULES.POOL_FACTORY, 'create_pool') as `${string}::${string}::${string}`,
            typeArguments: [params.tokenXType, params.tokenYType],
            arguments: [
                tx.object(SUI_CONFIG.factoryId!),
                tx.pure(bcs.U64.serialize(params.feeBps.toString())),
                coinX,
                coinY,
            ],
        });

        return tx;
    }

    /**
     * Initialize the factory (admin only)
     * Matches: PoolFactory::initialize
     */
    static initialize(): Transaction {
        const tx = new Transaction();

        tx.moveCall({
            target: getFullFunctionName(MODULES.POOL_FACTORY, 'initialize') as `${string}::${string}::${string}`,
            arguments: [],
        });

        return tx;
    }

    /**
     * Claim protocol fees (admin only)
     * Matches: PoolFactory::claim_protocol_fees
     */
    static claimProtocolFees(poolId: string): Transaction {
        const tx = new Transaction();

        tx.moveCall({
            target: getFullFunctionName(MODULES.POOL_FACTORY, 'claim_protocol_fees') as `${string}::${string}::${string}`,
            arguments: [
                tx.object(SUI_CONFIG.factoryId!),
                tx.object(poolId),
                tx.object(SUI_CONFIG.feeStoreId!),
            ],
        });

        return tx;
    }
}
