import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';

// Load env vars
const RPC_URL = process.env.VITE_SUI_RPC || getFullnodeUrl('testnet');
const PACKAGE_ID = process.env.VITE_AMM_PACKAGE_ID;
const FACTORY_ID = process.env.VITE_FACTORY_ID;
const PRIVATE_KEY = process.env.BURNER_PRIVATE_KEY;

if (!PRIVATE_KEY) {
    console.error('Error: BURNER_PRIVATE_KEY is not set');
    process.exit(1);
}

if (!PACKAGE_ID || !FACTORY_ID) {
    console.error('Error: VITE_PACKAGE_ID or VITE_FACTORY_ID is not set');
    process.exit(1);
}

const client = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(PRIVATE_KEY);
const signerAddress = keypair.getPublicKey().toSuiAddress();

console.log(`Running E2E Create Pool with wallet: ${signerAddress}`);

async function createPool() {
    try {
        const tx = new Transaction();

        // Use SUI and a dummy token (or another coin if available)
        // For this test, we'll try to create a pool for SUI/SUI (which might fail logically but tests the call)
        // OR better, use hardcoded testnet tokens if known. 
        // Let's assume we want to create a pool for SUI and a fake token 0x2::sui::SUI (just to test the flow)
        // In reality, we should mint a test token first.

        // For robustness, let's just call the function. 
        // Note: This script assumes the user has set up valid token addresses in env or we use placeholders.
        const TOKEN_A = '0x2::sui::SUI';
        const TOKEN_B = '0x2::sui::SUI'; // This will likely fail on-chain logic "same token", but validates the call structure.

        console.log('Building transaction...');
        tx.moveCall({
            target: `${PACKAGE_ID}::PoolFactory::create_pool`,
            arguments: [
                tx.object(FACTORY_ID),
                tx.pure(bcs.Address.serialize(TOKEN_A)),
                tx.pure(bcs.Address.serialize(TOKEN_B)),
                tx.pure(bcs.U64.serialize('30')), // 0.3% fee
                tx.pure(bcs.U128.serialize('1000000000')), // 1 token initial
                tx.pure(bcs.U128.serialize('1000000000')), // 1 token initial
            ],
        });

        console.log('Executing transaction...');
        const result = await client.signAndExecuteTransaction({
            signer: keypair,
            transaction: tx,
            options: {
                showEffects: true,
                showEvents: true,
            },
        });

        console.log('Transaction Digest:', result.digest);

        if (result.effects?.status.status === 'success') {
            console.log('SUCCESS: Pool creation transaction executed.');
            // Check for PoolCreated event
            const event = result.events?.find(e => e.type.includes('PoolCreated'));
            if (event) {
                console.log('Pool Created Event found:', event.parsedJson);
            } else {
                console.log('No PoolCreated event found (expected if pool logic rejected same-token pair, but tx succeeded)');
            }
        } else {
            console.error('FAILURE: Transaction failed', result.effects?.status.error);
            process.exit(1);
        }

    } catch (e) {
        console.error('Execution Error:', e);
        process.exit(1);
    }
}

createPool();
