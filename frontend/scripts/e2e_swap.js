import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';

const RPC_URL = process.env.VITE_SUI_RPC || getFullnodeUrl('testnet');
const PACKAGE_ID = process.env.VITE_AMM_PACKAGE_ID;
const FEE_STORE_ID = process.env.VITE_FEE_STORE_ID;
const CLOCK_ID = process.env.VITE_CLOCK_ID || '0x6';
const POOL_ID = process.env.TEST_POOL_ID; // Must be provided
const PRIVATE_KEY = process.env.BURNER_PRIVATE_KEY;

if (!PRIVATE_KEY || !POOL_ID || !FEE_STORE_ID) {
    console.error('Error: Missing env vars (BURNER_PRIVATE_KEY, TEST_POOL_ID, VITE_FEE_STORE_ID)');
    process.exit(1);
}

const client = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(PRIVATE_KEY);

async function swap() {
    try {
        const tx = new Transaction();

        // Swap 0.1 SUI (100000000)
        const amountIn = '100000000';
        const minOut = '0'; // No slippage protection for test

        tx.moveCall({
            target: `${PACKAGE_ID}::LiquidityPool::swap_x_for_y_entry`,
            arguments: [
                tx.object(POOL_ID),
                tx.object(FEE_STORE_ID),
                tx.pure(bcs.U128.serialize(amountIn)),
                tx.pure(bcs.U128.serialize(minOut)),
                tx.pure(bcs.U128.serialize('1000000')), // Max price numer (loose)
                tx.pure(bcs.U128.serialize('1')),       // Max price denom
                tx.pure(bcs.U64.serialize((Date.now() + 60000).toString())), // Deadline
                tx.object(CLOCK_ID),
            ],
        });

        const result = await client.signAndExecuteTransaction({
            signer: keypair,
            transaction: tx,
            options: { showEffects: true, showEvents: true },
        });

        console.log('Swap Digest:', result.digest);

        if (result.effects?.status.status === 'success') {
            console.log('SUCCESS: Swap executed.');
        } else {
            console.error('FAILURE: Swap failed', result.effects?.status.error);
            process.exit(1);
        }
    } catch (e) {
        console.error('Execution Error:', e);
        process.exit(1);
    }
}

swap();
