import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useCurrentAccount, useSignAndExecuteTransaction } from '@mysten/dapp-kit';
import { SUI_CONFIG, FEE_TIERS } from '../config/constants';
import { parseSuiAmount, selectCoinsWithBalance } from '../lib/sui';
import { Factory } from '../lib/contracts/Factory';
import { useTokens } from '../hooks/useTokens';
import { SuiClient } from '@mysten/sui.js/client';
import { findPoolsForPair, poolCache } from '../lib/poolDiscovery';
import { TokenSymbol } from '../components/TokenSymbol';

export function CreatePool() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const queryClient = useQueryClient();
  const { tokens, isLoading: tokensLoading } = useTokens();

  const initialXToken = tokens[0] || ({ address: '', symbol: 'N/A', name: 'N/A', decimals: 9 } as any);
  // If we only have 1 token (SUI), don't default Y to SUI as well. Leave it empty.
  const initialYToken = tokens.length > 1 ? tokens[1] : ({ address: '', symbol: 'Select Token', name: '', decimals: 9 } as any);
  
  const [tokenX, setTokenX] = useState(initialXToken);
  const [tokenY, setTokenY] = useState(initialYToken);
  const [feeTier, setFeeTier] = useState(FEE_TIERS[1]); // 0.3%
  const [initialX, setInitialX] = useState('');
  const [initialY, setInitialY] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');

  const suiClient = useMemo(
    () =>
      new SuiClient({
        url: SUI_CONFIG.rpcUrl,
      }),
    []
  );

  const handleCreatePool = async () => {
    setError('');

    if (!account) {
      setError('Please connect your wallet');
      return;
    }

    // Initial liquidity is optional, but if provided must be non-negative
    if ((initialX && parseFloat(initialX) < 0) || (initialY && parseFloat(initialY) < 0)) {
      setError('Initial liquidity amounts cannot be negative');
      return;
    }

    if (!tokenX || !tokenY || !tokenX.address || !tokenY.address) {
      setError('Please select valid tokens for the pool');
      return;
    }

    if (tokenX.address === tokenY.address) {
      setError('Token X and Token Y must be different');
      return;
    }

    try {
      setLoading(true);

      // Ensure pool does not already exist for this pair and fee tier
      const existingPools = await findPoolsForPair(suiClient, tokenX.address, tokenY.address);
      const duplicate = existingPools.find((p) => p.feeTier === feeTier.bps);
      if (duplicate) {
        setError('A pool for this pair and fee tier already exists');
        setLoading(false);
        return;
      }

      const amountXRaw = parseSuiAmount(initialX, tokenX.decimals);
      const amountYRaw = parseSuiAmount(initialY, tokenY.decimals);

      // Select coins if amounts > 0
      let coinXIds: string[] = [];
      if (BigInt(amountXRaw) > BigInt(0)) {
        coinXIds = await selectCoinsWithBalance(
          suiClient,
          account.address,
          tokenX.address,
          BigInt(amountXRaw)
        );
      }

      let coinYIds: string[] = [];
      if (BigInt(amountYRaw) > BigInt(0)) {
        coinYIds = await selectCoinsWithBalance(
          suiClient,
          account.address,
          tokenY.address,
          BigInt(amountYRaw)
        );
      }

      // Call PoolFactory::create_pool
      const tx = Factory.createPool({
        tokenXType: tokenX.address,
        tokenYType: tokenY.address,
        coinXIds,
        coinYIds,
        feeBps: feeTier.bps,
        initialX: amountXRaw,
        initialY: amountYRaw,
      });

      signAndExecute(
        {
          transaction: tx,
        },
        {
          onSuccess: (result: any) => {
            console.log('Pool created:', result);
            alert('Pool created successfully! Transaction: ' + result.digest);
            poolCache.invalidate();
            queryClient.invalidateQueries({ queryKey: ['balance'] });
            queryClient.invalidateQueries({ queryKey: ['allTokens'] });
            queryClient.invalidateQueries({ queryKey: ['positions'] });
            setInitialX('');
            setInitialY('');
          },
          onError: (error: any) => {
            console.error('Pool creation failed:', error);
            setError('Failed to create pool: ' + error.message);
          },
        }
      );
    } catch (error: any) {
      console.error('Error building transaction:', error);
      setError('Error: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-3xl font-bold mb-8">Create New Pool</h1>

      <div className="card">
        <div className="space-y-6">
          {error && (
            <div className="p-3 bg-red-900/40 border border-red-500/60 rounded text-sm text-red-200">
              {error}
            </div>
          )}
          {/* Token X */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Token X</label>
            {tokensLoading ? (
              <div className="input w-full">Loading tokens...</div>
            ) : (
              <div className="space-y-2">
                <select
                  className="input w-full"
                  value={tokenX.address}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'custom') {
                      setTokenX({ ...tokenX, address: '' });
                    } else {
                      const next = tokens.find((t) => t.address === val) || tokens[0];
                      setTokenX(next);
                      if (next.address === tokenY.address) {
                        const other = tokens.find((t) => t.address !== next.address) || next;
                        setTokenY(other);
                      }
                    }
                  }}
                >
                  {tokens.map((token) => (
                    <option key={token.address} value={token.address}>
                      {token.symbol} - {token.name}
                    </option>
                  ))}
                  <option value="custom">+ Import Custom Token</option>
                </select>
                
                {(!tokens.find(t => t.address === tokenX.address) || tokenX.address === '') && (
                  <input 
                    type="text" 
                    placeholder="Enter Token X Address (0x...)"
                    className="input w-full text-sm font-mono"
                    value={tokenX.address}
                    onChange={(e) => setTokenX({ ...tokenX, address: e.target.value, symbol: 'CUSTOM', name: 'Custom Token' })}
                  />
                )}
              </div>
            )}
          </div>

          {/* Token Y */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Token Y</label>
            {tokensLoading ? (
              <div className="input w-full">Loading tokens...</div>
            ) : (
              <div className="space-y-2">
                <select
                  className="input w-full"
                  value={tokenY.address}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'custom') {
                      setTokenY({ ...tokenY, address: '' });
                    } else {
                      const next = tokens.find((t) => t.address === val) || tokens[1] || tokens[0];
                      setTokenY(next);
                      if (next.address === tokenX.address) {
                        const other = tokens.find((t) => t.address !== next.address) || next;
                        setTokenX(other);
                      }
                    }
                  }}
                >
                  {tokens.map((token) => (
                    <option key={token.address} value={token.address}>
                      {token.symbol} - {token.name}
                    </option>
                  ))}
                  <option value="custom">+ Import Custom Token</option>
                </select>
                
                {(!tokens.find(t => t.address === tokenY.address) || tokenY.address === '') && (
                  <input 
                    type="text" 
                    placeholder="Enter Token Y Address (0x...)"
                    className="input w-full text-sm font-mono"
                    value={tokenY.address}
                    onChange={(e) => setTokenY({ ...tokenY, address: e.target.value, symbol: 'CUSTOM', name: 'Custom Token' })}
                  />
                )}
              </div>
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
                <label className="block text-sm text-gray-300 mb-1 flex items-center gap-1">
                  Amount <TokenSymbol type={tokenX.address} />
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
                <label className="block text-sm text-gray-300 mb-1 flex items-center gap-1">
                  Amount <TokenSymbol type={tokenY.address} />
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
                Initial price: 1 <TokenSymbol type={tokenX.address} /> = {(parseFloat(initialY) / parseFloat(initialX)).toFixed(4)} <TokenSymbol type={tokenY.address} />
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
