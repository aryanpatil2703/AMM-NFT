import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { MODULES } from '../../config/constants';
import { getFullFunctionName } from '../sui';
import { SUI_CONFIG } from '../../config/constants';

export class LPPositionNFT {
    /**
     * Transfer LP Position NFT
     * Matches: LPPositionNFT::transfer_position
     */
    static transferPosition(params: {
        positionId: string;
        recipient: string;
    }): Transaction {
        const tx = new Transaction();

        tx.moveCall({
            target: getFullFunctionName(MODULES.LP_POSITION_NFT, 'transfer_position') as `${string}::${string}::${string}`,
            arguments: [
                tx.object(params.positionId),
                tx.pure(bcs.Address.serialize(params.recipient)),
            ],
        });

        return tx;
    }

    /**
     * Burn empty LP Position NFT
     * Matches: LPPositionNFT::burn
     */
    static burn(params: {
        positionId: string;
    }): Transaction {
        const tx = new Transaction();

        tx.moveCall({
            target: getFullFunctionName(MODULES.LP_POSITION_NFT, 'burn') as `${string}::${string}::${string}`,
            arguments: [
                tx.object(params.positionId),
                tx.object(SUI_CONFIG.nftStoreId!),
            ],
        });

        return tx;
    }
}
