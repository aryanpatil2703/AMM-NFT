import { Transaction } from '@mysten/sui/transactions';
import { SUI_CONFIG, MODULES } from '../../config/constants';
import { getFullFunctionName } from '../sui';

export class FeeDistributor {
    /**
     * Claim fees from LP position
     * Matches: AMM::claim_fees_for_position
     */
    static claimFees(params: {
        poolId: string;
        positionId: string;
        tokenXType: string;
        tokenYType: string;
    }): Transaction {
        const tx = new Transaction();

        tx.moveCall({
            target: getFullFunctionName(MODULES.AMM, 'claim_fees_for_position') as `${string}::${string}::${string}`,
            typeArguments: [params.tokenXType, params.tokenYType],
            arguments: [
                tx.object(SUI_CONFIG.feeStoreId!),
                tx.object(params.positionId),
                tx.object(params.poolId),
            ],
        });

        return tx;
    }

    /**
     * Auto-compound fees for position
     * Matches: AMM::auto_compound_fees_for_position
     */
    static autoCompound(params: {
        poolId: string;
        positionId: string;
        tokenXType: string;
        tokenYType: string;
    }): Transaction {
        const tx = new Transaction();

        tx.moveCall({
            target: getFullFunctionName(MODULES.AMM, 'auto_compound_fees_for_position') as `${string}::${string}::${string}`,
            typeArguments: [params.tokenXType, params.tokenYType],
            arguments: [
                tx.object(SUI_CONFIG.feeStoreId!),
                tx.object(params.positionId),
                tx.object(params.poolId),
            ],
        });

        return tx;
    }
}
