import { useState } from 'react';
import { useCurrentAccount, useSignAndExecuteTransaction } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { SUI_CONFIG, MODULES, FEE_TIERS, DEMO_TOKENS } from '../config/constants';
import { getFullFunctionName, parseSuiAmount } from '../lib/sui';

export function CreatePool() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();

  const initialXToken = DEMO_TOKENS[0] || ({ address: '', symbol: 'N/A', name: 'N/A', decimals: 9 } as any);
  const initialYToken = DEMO_TOKENS[1] || DEMO_TOKENS[0] || ({ address: '', symbol: 'N/A', name: 'N/A', decimals: 9 } as any);
  const [tokenX, setTokenX] = useState(initialXToken);
  const [tokenY, setTokenY] = useState(initialYToken);
  const [feeTier, setFeeTier] = useState(FEE_TIERS[1]); // 0.3%
  const [initialX, setInitialX] = useState('');
  const [initialY, setInitialY] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCreatePool = async () => {
    if (!account) {
      alert('Please connect your wallet');
      return;
    }

    if (!initialX || !initialY || parseFloat(initialX) <= 0 || parseFloat(initialY) <= 0) {
      alert('Please enter valid initial liquidity amounts');
      return;
    }

    try {
      setLoading(true);

      const tx = new Transaction();
      
      const amountXRaw = parseSuiAmount(initialX, tokenX.decimals);
      const amountYRaw = parseSuiAmount(initialY, tokenY.decimals);

      // Call PoolFactory::create_pool
      // Signature: create_pool(factory, token_x, token_y, fee_bps, initial_x, initial_y, ctx)
      tx.moveCall({
        target: getFullFunctionName(MODULES.POOL_FACTORY, 'create_pool') as `${string}::${string}::${string}`,
        arguments: [
          tx.object(SUI_CONFIG.factoryId || ''), // factory: &mut Factory
          tx.pure(bcs.Address.serialize(tokenX.address)), // token_x: address
          tx.pure(bcs.Address.serialize(tokenY.address)), // token_y: address
          tx.pure(bcs.U64.serialize(feeTier.bps.toString())), // fee_bps: u64
          tx.pure(bcs.U128.serialize(amountXRaw)), // initial_x: u128
          tx.pure(bcs.U128.serialize(amountYRaw)), // initial_y: u128
        ],
      });

      signAndExecute(
        {
          transaction: tx,
        },
        {
          onSuccess: (result: any) => {
            console.log('Pool created:', result);
            alert('Pool created successfully! Transaction: ' + result.digest);
            setInitialX('');
            setInitialY('');
          },
          onError: (error: any) => {
            console.error('Pool creation failed:', error);
            alert('Failed to create pool: ' + error.message);
          },
        }
      );
    } catch (error: any) {
      console.error('Error building transaction:', error);
      alert('Error: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-3xl font-bold mb-8">Create New Pool</h1>

      <div className="card">
        <div className="space-y-6">
          {/* Token X */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Token X</label>
            {DEMO_TOKENS.length > 0 ? (
              <select
                className="input w-full"
                value={tokenX.address}
                onChange={(e) => {
                  const token = DEMO_TOKENS.find((t) => t.address === e.target.value);
                  if (token) setTokenX(token);
                }}
              >
                {DEMO_TOKENS.map((token) => (
                  <option key={token.address} value={token.address}>
                    {token.symbol} - {token.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="input w-full">No tokens configured</div>
            )}
          </div>

          {/* Token Y */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Token Y</label>
            {DEMO_TOKENS.length > 0 ? (
              <select
                className="input w-full"
                value={tokenY.address}
                onChange={(e) => {
                  const token = DEMO_TOKENS.find((t) => t.address === e.target.value);
                  if (token) setTokenY(token);
                }}
              >
                {DEMO_TOKENS.map((token) => (
                  <option key={token.address} value={token.address}>
                    {token.symbol} - {token.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="input w-full">No tokens configured</div>
            )}
          </div>

          {/* Fee Tier */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Fee Tier</label>
            <div className="grid grid-cols-3 gap-2">
              {FEE_TIERS.map((tier) => (
                <button
                  key={tier.bps}
                  className={`py-3 px-4 rounded-lg text-center transition-colors ${
                    feeTier.bps === tier.bps
                      ? 'bg-primary-600 text-white'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                  onClick={() => setFeeTier(tier)}
                >
                  <div className="font-bold">{tier.label}</div>
                  <div className="text-xs opacity-75">{tier.bps} bps</div>
                </button>
              ))}
            </div>
            <p className="text-sm text-gray-400 mt-2">
              Standard: 0.3% | Low volatility: 0.05% | High volatility: 1%
            </p>
          </div>

          {/* Initial Liquidity */}
          <div className="bg-gray-700 rounded-lg p-4">
            <h3 className="font-medium mb-4">Initial Liquidity (Optional but Recommended)</h3>
            
            <div className="space-y-3">
              <div>
                <label className="block text-sm text-gray-300 mb-1">
                  Amount {tokenX.symbol}
                </label>
                <input
                  type="number"
                  className="input w-full"
                  placeholder="0.0"
                  value={initialX}
                  onChange={(e) => setInitialX(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-sm text-gray-300 mb-1">
                  Amount {tokenY.symbol}
                </label>
                <input
                  type="number"
                  className="input w-full"
                  placeholder="0.0"
                  value={initialY}
                  onChange={(e) => setInitialY(e.target.value)}
                />
              </div>
            </div>

            {initialX && initialY && (
              <div className="mt-3 text-sm text-gray-400">
                Initial price: 1 {tokenX.symbol} = {(parseFloat(initialY) / parseFloat(initialX)).toFixed(4)} {tokenY.symbol}
              </div>
            )}
          </div>

          {/* Create Button */}
          <button
            className="btn-primary w-full"
            onClick={handleCreatePool}
            disabled={loading || !account}
          >
            {loading ? 'Creating Pool...' : account ? 'Create Pool' : 'Connect Wallet'}
          </button>

          {/* Info */}
          <div className="bg-blue-900/20 border border-blue-500/50 rounded-lg p-4">
            <h4 className="font-medium text-blue-400 mb-2">ℹ️ Pool Creation</h4>
            <ul className="text-sm text-gray-300 space-y-1">
              <li>• You will be the pool creator and earn a portion of fees</li>
              <li>• Initial liquidity helps bootstrap trading</li>
              <li>• Pool cannot be deleted once created</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
