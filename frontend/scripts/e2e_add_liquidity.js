import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';

const RPC_URL = process.env.VITE_SUI_RPC || getFullnodeUrl('testnet');
const PACKAGE_ID = process.env.VITE_AMM_PACKAGE_ID;
const NFT_STORE_ID = process.env.VITE_NFT_STORE_ID;
const FEE_STORE_ID = process.env.VITE_FEE_STORE_ID;
const POOL_ID = process.env.TEST_POOL_ID;
const PRIVATE_KEY = process.env.BURNER_PRIVATE_KEY;

if (!PRIVATE_KEY || !POOL_ID || !NFT_STORE_ID || !FEE_STORE_ID) {
    console.error('Error: Missing env vars');
    process.exit(1);
}

const client = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(PRIVATE_KEY);

async function addLiquidity() {
    try {
        const tx = new Transaction();

        const amountX = '100000000';
        const amountY = '100000000';
        const metadata = JSON.stringify({ description: 'Test Position' });
        const metadataBytes = new TextEncoder().encode(metadata);

        tx.moveCall({
            target: `${PACKAGE_ID}::AMM::add_liquidity_with_nft`,
            arguments: [
                tx.object(POOL_ID),
                tx.object(NFT_STORE_ID),
                tx.object(FEE_STORE_ID),
                tx.pure(bcs.U128.serialize(amountX)),
                tx.pure(bcs.U128.serialize(amountY)),
                tx.pure(bcs.vector(bcs.U8).serialize(Array.from(metadataBytes))),
            ],
        });

        const result = await client.signAndExecuteTransaction({
            signer: keypair,
            transaction: tx,
            options: { showEffects: true, showEvents: true },
        });

        console.log('Add Liquidity Digest:', result.digest);

        if (result.effects?.status.status === 'success') {
            console.log('SUCCESS: Liquidity added.');
        } else {
            console.error('FAILURE: Add liquidity failed', result.effects?.status.error);
            process.exit(1);
        }
    } catch (e) {
        console.error('Execution Error:', e);
        process.exit(1);
    }
}

addLiquidity();
