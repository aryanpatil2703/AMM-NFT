import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useCurrentAccount, useSignAndExecuteTransaction } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { SUI_CONFIG, MODULES, SLIPPAGE_OPTIONS } from '../config/constants';
import {
  calculateExpectedOutput,
  calculatePriceImpact,
  calculateDeadline,
  parseSuiAmount,
  getFullFunctionName,
} from '../lib/sui';
import { fetchSwapEvents, formatTimestamp } from '../lib/sui';
import { validateTokenAmount, validateSlippage, validateDeadline } from '../lib/validation';
import { SuiClient } from '@mysten/sui.js/client';
import { findPoolsForPair, selectBestPool } from '../lib/poolDiscovery';
import { useTokens } from '../hooks/useTokens';

interface TokenOption {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
}

export function Swap() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();

  // Discover tokens from on-chain pools
  const { tokens, isLoading: tokensLoading } = useTokens();

  const [tokenFrom, setTokenFrom] = useState<TokenOption | null>(null);
  const [tokenTo, setTokenTo] = useState<TokenOption | null>(null);
  const [amountIn, setAmountIn] = useState('');
  const [slippage, setSlippage] = useState(0.005); // 0.5%
  const [customSlippage, setCustomSlippage] = useState('');
    const [error, setError] = useState<string>('');
    const [success, setSuccess] = useState<string>('');
    // Restore slippage from localStorage
    useEffect(() => {
      const saved = localStorage.getItem('slippageTolerance');
      if (saved) {
        const v = Number(saved);
        if (!isNaN(v)) setSlippage(v);
      }
    }, []);

    useEffect(() => {
      localStorage.setItem('slippageTolerance', String(slippage));
    }, [slippage]);
  const [deadline, setDeadline] = useState('20'); // minutes
  const [loading, setLoading] = useState(false);
  // Optional: user balance can be fetched and validated
  // const [userBalance, setUserBalance] = useState<string>('');

  // Initialize default tokens once loaded
  useEffect(() => {
    if (!tokensLoading && tokens.length >= 2 && !tokenFrom && !tokenTo) {
      setTokenFrom(tokens[0]);
      setTokenTo(tokens[1]);
    }
  }, [tokensLoading, tokens, tokenFrom, tokenTo]);

  // Sui client for pool discovery
  const suiClient = useMemo(
    () =>
      new SuiClient({
        url: SUI_CONFIG.rpcUrl,
      }),
    []
  );

  // Find best pool for selected pair
  const { data: bestPool, isLoading: poolLoading } = useQuery({
    queryKey: ['best-pool', tokenFrom?.address, tokenTo?.address],
    queryFn: async () => {
      if (!tokenFrom || !tokenTo) return null;
      const pools = await findPoolsForPair(suiClient, tokenFrom.address, tokenTo.address);
      return selectBestPool(pools);
    },
    enabled: !!tokenFrom && !!tokenTo,
    staleTime: 10_000,
  });

  const poolId = bestPool?.objectId || null;

  const reserveX = bestPool ? parseInt(bestPool.reserveX || '0') : 0;
  const reserveY = bestPool ? parseInt(bestPool.reserveY || '0') : 0;

  const amountInNum = parseFloat(amountIn) || 0;
  const expectedOut = reserveX > 0 && reserveY > 0 ? calculateExpectedOutput(amountInNum, reserveX, reserveY, 30) : 0;
  const priceImpact = reserveX > 0 && reserveY > 0 ? calculatePriceImpact(amountInNum, reserveX, reserveY) : 0;
  const minOut = expectedOut * (1 - slippage);
  const price = reserveX > 0 ? reserveY / reserveX : 0;

  const { data: events, isLoading: eventsLoading } = useQuery({
    queryKey: ['swap-events', poolId],
    queryFn: () => (poolId ? fetchSwapEvents(poolId as string, 20) : Promise.resolve([])),
    enabled: !!poolId,
  });

  const handleSwap = async () => {
      setError('');
      setSuccess('');
    
    if (!account) {
        setError('Please connect your wallet');
      return;
    }

    if (!tokenFrom || !tokenTo) {
      setError('Please select tokens to swap');
      return;
    }

      // Validate amount
      const amountValidation = validateTokenAmount(amountIn, tokenFrom.decimals);
      if (!amountValidation.valid) {
        setError(amountValidation.error || 'Invalid amount');
        return;
      }

      // Validate slippage
      const slippageValidation = validateSlippage(slippage * 100);
      if (!slippageValidation.valid) {
        setError(slippageValidation.error || 'Invalid slippage');
        return;
      }

      // Validate deadline
      const deadlineValidation = validateDeadline(parseInt(deadline));
      if (!deadlineValidation.valid) {
        setError(deadlineValidation.error || 'Invalid deadline');
        return;
      }

      // Check pool exists and has liquidity
      if (!poolId) {
        setError('No pool available. Please select a different token pair or create a pool.');
        return;
      }

      if (reserveX === 0 || reserveY === 0) {
        setError('Pool has no liquidity. Cannot execute swap.');
      return;
    }

    try {
      setLoading(true);

      const tx = new Transaction();
      
      // Calculate parameters
      const amountInRaw = parseSuiAmount(amountIn, tokenFrom.decimals);
      const minOutRaw = Math.floor(minOut * Math.pow(10, tokenTo.decimals)).toString();
      const deadlineMs = calculateDeadline(parseInt(deadline));
      
      // Build transaction matching contract signature:
      // swap_x_for_y_entry(pool, fee_store, amount_in, min_out, max_price_numer, max_price_denom, deadline_ms, clock, ctx)
      
      // NOTE: You need a pool object ID. For demo, use VITE_DEMO_POOL_1 from .env
      
      tx.moveCall({
        target: getFullFunctionName(MODULES.LIQUIDITY_POOL, 'swap_x_for_y_entry') as `${string}::${string}::${string}`,
        arguments: [
          tx.object(poolId), // pool: &mut Pool
          tx.object(SUI_CONFIG.feeStoreId || ''), // fee_store: &mut FeeStore
          tx.pure(bcs.U128.serialize(amountInRaw)), // amount_in: u128
          tx.pure(bcs.U128.serialize(minOutRaw)), // min_out: u128
          tx.pure(bcs.U128.serialize(Math.floor(price * 10000).toString())), // max_price_numer: u128
          tx.pure(bcs.U128.serialize('10000')), // max_price_denom: u128
          tx.pure(bcs.U64.serialize(deadlineMs.toString())), // deadline_ms: u64
          tx.object(SUI_CONFIG.clockId), // clock: &Clock
        ],
      });

      signAndExecute(
        {
          transaction: tx,
        },
        {
          onSuccess: (result: any) => {
            console.log('Swap successful:', result);
            setSuccess('Swap successful! Transaction: ' + result.digest);
            setAmountIn('');
          },
          onError: (error: any) => {
            console.error('Swap failed:', error);
            setError('Swap failed: ' + error.message);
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
      <h1 className="text-3xl font-bold mb-8">Swap Tokens</h1>

        {/* Error/Success Messages */}
        {error && (
          <div className="mb-4 p-4 bg-red-900/50 border border-red-500 rounded-lg text-red-200">
            <div className="flex items-start">
              <span className="mr-2">⚠️</span>
              <div>
                <div className="font-semibold">Error</div>
                <div className="text-sm mt-1">{error}</div>
              </div>
            </div>
          </div>
        )}
      
        {success && (
          <div className="mb-4 p-4 bg-green-900/50 border border-green-500 rounded-lg text-green-200">
            <div className="flex items-start">
              <span className="mr-2">✅</span>
              <div>
                <div className="font-semibold">Success</div>
                <div className="text-sm mt-1">{success}</div>
              </div>
            </div>
          </div>
        )}

        {!poolId && tokenFrom && tokenTo && !tokensLoading && (
          <div className="mb-4 p-4 bg-yellow-900/50 border border-yellow-500 rounded-lg text-yellow-200">
            <div className="flex items-start">
              <span className="mr-2">ℹ️</span>
              <div>
                <div className="font-semibold">No Pool Available</div>
                <div className="text-sm mt-1">
                  Create a pool for this token pair or select different tokens.
                </div>
              </div>
            </div>
          </div>
        )}

        {poolId && (reserveX === 0 || reserveY === 0) && !poolLoading && (
          <div className="mb-4 p-4 bg-yellow-900/50 border border-yellow-500 rounded-lg text-yellow-200">
            <div className="flex items-start">
              <span className="mr-2">ℹ️</span>
              <div>
                <div className="font-semibold">No Liquidity</div>
                <div className="text-sm mt-1">
                  This pool has no liquidity. Add liquidity to enable swaps.
                </div>
              </div>
            </div>
          </div>
        )}

      <div className="card">
        {/* From Token */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-300 mb-2">From</label>
          <div className="flex gap-2">
            {tokensLoading ? (
              <div className="input flex-shrink-0">Loading tokens...</div>
            ) : tokens.length > 0 ? (
              <select
                className="input flex-shrink-0"
                value={tokenFrom?.address || ''}
                onChange={(e) => {
                  const next = tokens.find((t) => t.address === e.target.value) || null;
                  setTokenFrom(next);
                  if (next && tokenTo && next.address === tokenTo.address) {
                    const other = tokens.find((t) => t.address !== next.address) || null;
                    setTokenTo(other);
                  }
                }}
              >
                {tokens.map((token) => (
                  <option key={token.address} value={token.address}>
                    {token.symbol}
                  </option>
                ))}
              </select>
            ) : (
              <div className="input flex-shrink-0">No tokens discovered</div>
            )}
            <input
              type="text"
              className="input flex-1"
              placeholder="0.0"
              value={amountIn}
              onChange={(e) => setAmountIn(e.target.value)}
            />
          </div>
        </div>

        {/* Swap Direction Arrow */}
        <div className="flex justify-center my-4">
          <button
            className="p-2 bg-gray-700 rounded-lg hover:bg-gray-600 transition-colors"
            onClick={() => {
              const temp = tokenFrom;
              setTokenFrom(tokenTo);
              setTokenTo(temp);
            }}
          >
            ↓
          </button>
        </div>

        {/* To Token */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-300 mb-2">To</label>
          <div className="flex gap-2">
            {tokensLoading ? (
              <div className="input flex-shrink-0">Loading tokens...</div>
            ) : tokens.length > 0 ? (
              <select
                className="input flex-shrink-0"
                value={tokenTo?.address || ''}
                onChange={(e) => {
                  const next = tokens.find((t) => t.address === e.target.value) || null;
                  setTokenTo(next);
                  if (next && tokenFrom && next.address === tokenFrom.address) {
                    const other = tokens.find((t) => t.address !== next.address) || null;
                    setTokenFrom(other);
                  }
                }}
              >
                {tokens.map((token) => (
                  <option key={token.address} value={token.address}>
                    {token.symbol}
                  </option>
                ))}
              </select>
            ) : (
              <div className="input flex-shrink-0">No tokens discovered</div>
            )}
            <input
              type="text"
              className="input flex-1"
              placeholder="0.0"
              value={expectedOut.toFixed(4)}
              readOnly
            />
          </div>
        </div>

        {/* Quote Info */}
        {amountInNum > 0 && (
          <div className="bg-gray-700 rounded-lg p-4 mb-6 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Price</span>
              <span>
                1 {tokenFrom?.symbol ?? ''} = {price.toFixed(4)} {tokenTo?.symbol ?? ''}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Price Impact</span>
              <span className={priceImpact > 5 ? 'text-red-400' : 'text-green-400'}>
                {priceImpact.toFixed(2)}%
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Minimum Received</span>
              <span>
                {minOut.toFixed(4)} {tokenTo?.symbol ?? ''}
              </span>
            </div>
          </div>
        )}

        {/* Slippage Settings */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Slippage Tolerance
          </label>
          <div className="flex gap-2">
            {SLIPPAGE_OPTIONS.map((option) => (
              <button
                key={option.label}
                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                  slippage === option.value
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
                onClick={() => {
                  if (option.value === -1) {
                    // Custom
                    setSlippage(parseFloat(customSlippage) / 100 || 0.005);
                  } else {
                    setSlippage(option.value);
                  }
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
          {slippage === -1 && (
            <input
              type="number"
              className="input mt-2 w-full"
              placeholder="Custom slippage %"
              value={customSlippage}
              onChange={(e) => {
                setCustomSlippage(e.target.value);
                setSlippage(parseFloat(e.target.value) / 100 || 0.005);
              }}
            />
          )}
        </div>

        {/* Deadline */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Transaction Deadline (minutes)
          </label>
          <input
            type="number"
            className="input w-full"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </div>

        {/* Swap Button */}
        <button
          className="btn-primary w-full"
          onClick={handleSwap}
           disabled={loading || !account || !amountIn || !poolId || reserveX === 0 || reserveY === 0}
        >
           {loading 
            ? 'Swapping...' 
            : !account 
            ? 'Connect Wallet' 
            : !poolId 
            ? 'No Pool Available'
            : reserveX === 0 || reserveY === 0
            ? 'No Liquidity'
            : 'Swap'}
        </button>
      </div>

      {/* Swap History */}
      <div className="card mt-8">
        <h2 className="text-xl font-bold mb-4">Recent Swaps</h2>
        {!poolId ? (
          <div className="text-center text-gray-400 py-8">
            Set `VITE_DEMO_POOL_1` in `.env` to see events
          </div>
        ) : eventsLoading ? (
          <div className="text-center text-gray-400 py-8">Loading events…</div>
        ) : events && events.length > 0 ? (
          <div className="space-y-2">
            {events.map((ev) => (
              <div key={ev.id} className="flex justify-between text-sm py-2 border-b border-gray-700">
                <span className="text-gray-400">{formatTimestamp(ev.timestampMs || Date.now())}</span>
                <span>
                  In: {ev.amountIn || ev.xIn} → Out: {ev.amountOut || ev.yOut}
                  {ev.trader ? ` · Trader ${ev.trader.slice(0,6)}…` : ''}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center text-gray-400 py-8">No recent swaps found</div>
        )}
      </div>
    </div>
  );
}
