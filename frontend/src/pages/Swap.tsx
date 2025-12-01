import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentAccount, useSignAndExecuteTransaction } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { ArrowsRightLeftIcon } from '@heroicons/react/24/outline';
import { SUI_CONFIG, SLIPPAGE_OPTIONS } from '../config/constants';
import {
  calculateDeadline,
  parseSuiAmount,
  getAmmQuote,
  formatSuiAmount,
  selectCoinsWithBalance,
  normalizeSuiType,
} from '../lib/sui';
import { LiquidityPool } from '../lib/contracts/LiquidityPool';
import { fetchSwapEvents, formatTimestamp } from '../lib/sui';
import { validateTokenAmount, validateSlippage, validateDeadline } from '../lib/validation';
import { SuiClient } from '@mysten/sui.js/client';
import { findPoolsForPair, selectBestPool } from '../lib/poolDiscovery';
import { useTokens } from '../hooks/useTokens';
import { useBalance } from '../hooks/useBalance';
import { useToasts } from '../hooks/useToasts';
import { TokenIcon } from '../components/TokenIcon';
import { TokenSymbol } from '../components/TokenSymbol';
import { parseTransactionError } from '../lib/errorHandling';

interface TokenOption {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoUrl?: string;
}

export function Swap() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { addToast, ToastContainer } = useToasts();
  const queryClient = useQueryClient();

  // Discover tokens from on-chain pools
  const { tokens, isLoading: tokensLoading } = useTokens();

  const [tokenFrom, setTokenFrom] = useState<TokenOption | null>(null);
  const [tokenTo, setTokenTo] = useState<TokenOption | null>(null);
  const [amountIn, setAmountIn] = useState('');
  const [slippage, setSlippage] = useState(0.005); // 0.5%
  const [customSlippage, setCustomSlippage] = useState('');
  const [isCustomSlippage, setIsCustomSlippage] = useState(false);
  const [inlineError, setInlineError] = useState<string>('');
  // Restore slippage from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('slippageTolerance');
    if (saved) {
      const v = Number(saved);
      if (!isNaN(v)) setSlippage(v);
      if (!isNaN(v)) {
        const matchesPreset = SLIPPAGE_OPTIONS.some((option) => option.value === v);
        setIsCustomSlippage(!matchesPreset);
        if (!matchesPreset) {
          setCustomSlippage((v * 100).toString());
        }
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('slippageTolerance', String(slippage));
  }, [slippage]);
  const [deadline, setDeadline] = useState('20'); // minutes
  const [loading, setLoading] = useState(false);

  // On-chain wallet balance for from-token
  const { rawBalance: rawFromBalance } = useBalance(tokenFrom?.address);
  const formattedFromBalance = useMemo(() => {
    if (!tokenFrom) return 0;
    return rawFromBalance / Math.pow(10, tokenFrom.decimals);
  }, [rawFromBalance, tokenFrom]);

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

  const ammQuote =
    reserveX > 0 && reserveY > 0 && amountInNum > 0
      ? getAmmQuote(
          BigInt(Math.floor(amountInNum * Math.pow(10, tokenFrom?.decimals ?? 9))),
          BigInt(bestPool?.reserveX || '0'),
          BigInt(bestPool?.reserveY || '0'),
          BigInt(30)
        )
      : undefined;

  const expectedOutRaw = ammQuote?.expectedOut ?? BigInt(0);
  const idealOutRaw = ammQuote?.idealOut ?? BigInt(0);
  const priceImpact = ammQuote ? Number(ammQuote.priceImpactBps) / 100 : 0;

  const minOutRaw = ammQuote
    ? (expectedOutRaw * BigInt(Math.floor((1 - slippage) * 10_000))) / BigInt(10_000)
    : BigInt(0);

  const price = reserveX > 0 ? reserveY / reserveX : 0;

  const { data: events, isLoading: eventsLoading } = useQuery({
    queryKey: ['swap-events', poolId],
    queryFn: () => (poolId ? fetchSwapEvents(poolId as string, 20) : Promise.resolve([])),
    enabled: !!poolId,
  });

  const handleFlipTokens = () => {
    if (!tokenFrom || !tokenTo) return;
    setTokenFrom(tokenTo);
    setTokenTo(tokenFrom);
  };

  const handleSelectMax = () => {
    if (!tokenFrom || formattedFromBalance <= 0) return;
    const precision = Math.min(tokenFrom.decimals, 6);
    setAmountIn(formattedFromBalance.toFixed(precision));
  };

  const isSwapDisabled =
    loading ||
    !account ||
    !tokenFrom ||
    !tokenTo ||
    amountInNum <= 0 ||
    !poolId ||
    reserveX === 0 ||
    reserveY === 0;

  const buttonLabel = !account
    ? 'Connect Wallet'
    : !tokenFrom || !tokenTo
    ? 'Select Tokens'
    : !poolId
    ? 'No Pool Available'
    : reserveX === 0 || reserveY === 0
    ? 'No Liquidity'
    : amountInNum <= 0
    ? 'Enter Amount'
    : 'Swap';

  const handleSwap = async () => {
    setInlineError('');

    if (!account) {
      setInlineError('Please connect your wallet');
      return;
    }

    if (!tokenFrom || !tokenTo) {
      setInlineError('Please select tokens to swap');
      return;
    }

    const amountValidation = validateTokenAmount(amountIn, tokenFrom.decimals);
    if (!amountValidation.valid) {
      setInlineError(amountValidation.error || 'Invalid amount');
      return;
    }

    if (formattedFromBalance > 0 && amountInNum > formattedFromBalance) {
      setInlineError('Insufficient balance for this swap amount');
      return;
    }

    const slippageValidation = validateSlippage(slippage * 100);
    if (!slippageValidation.valid) {
      setInlineError(slippageValidation.error || 'Invalid slippage');
      return;
    }

    const deadlineValidation = validateDeadline(parseInt(deadline));
    if (!deadlineValidation.valid) {
      setInlineError(deadlineValidation.error || 'Invalid deadline');
      return;
    }

    if (!poolId) {
      setInlineError('No pool available. Please select another pair or create a pool.');
      return;
    }

    if (reserveX === 0 || reserveY === 0) {
      setInlineError('Pool has no liquidity. Cannot execute swap.');
      return;
    }

    try {
      setLoading(true);

      let tx: Transaction;
      const amountInRaw = parseSuiAmount(amountIn, tokenFrom.decimals);
      const deadlineMs = calculateDeadline(parseInt(deadline));

      // Select coins for input
      const coinInIds = await selectCoinsWithBalance(
        suiClient,
        account.address,
        tokenFrom.address,
        BigInt(amountInRaw)
      );

      // Normalize types for comparison
      const normTokenFrom = normalizeSuiType(tokenFrom.address);
      const normPoolX = normalizeSuiType(bestPool?.tokenX || '');
      
      const MAX_PRICE_DENOM = 1_000_000_000_000n; // 10^12
      const amtIn = BigInt(amountInRaw);
      const minOut = BigInt(minOutRaw);

      // Calculate maxPriceNumer based on the worst acceptable execution price
      // maxPrice = amountIn / minOut
      // maxPriceNumer = (amountIn * MAX_PRICE_DENOM) / minOut
      // We ceil the result to be safe
      let maxPriceNumer = 0n;
      if (minOut > 0n) {
        maxPriceNumer = (amtIn * MAX_PRICE_DENOM + minOut - 1n) / minOut;
      } else {
        // If minOut is 0 (e.g. 100% slippage), allow any price. Set a very large number.
        maxPriceNumer = MAX_PRICE_DENOM * 1_000_000n; 
      }

      if (normTokenFrom === normPoolX) {
        // Swap X for Y
        tx = LiquidityPool.swapXForY({
          poolId,
          coinInIds,
          amountIn: amountInRaw,
          minOut: minOutRaw,
          maxPriceNumer: maxPriceNumer.toString(),
          maxPriceDenom: MAX_PRICE_DENOM.toString(),
          deadlineMs,
          tokenXType: bestPool?.tokenX || '',
          tokenYType: bestPool?.tokenY || '',
        });
      } else {
        // Swap Y for X
        tx = LiquidityPool.swapYForX({
          poolId,
          coinInIds,
          amountIn: amountInRaw,
          minOut: minOutRaw,
          maxPriceNumer: maxPriceNumer.toString(),
          maxPriceDenom: MAX_PRICE_DENOM.toString(),
          deadlineMs,
          tokenXType: bestPool?.tokenX || '',
          tokenYType: bestPool?.tokenY || '',
        });
      }

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: (result: any) => {
            addToast('Swap successful!', 'success', result.digest, SUI_CONFIG.network);
            setAmountIn('');
            // Invalidate balances and tokens to update UI
            queryClient.invalidateQueries({ queryKey: ['balance'] });
            queryClient.invalidateQueries({ queryKey: ['allTokens'] });
            queryClient.invalidateQueries({ queryKey: ['best-pool'] });
          },
          onError: (error: any) => {
            console.error('Swap failed:', error);
            const friendly = parseTransactionError(error);
            addToast(`Swap failed: ${friendly}`, 'error');
          },
        }
      );
    } catch (error: any) {
      console.error('Error building transaction:', error);
      addToast(`Swap failed: ${error.message ?? 'Unknown error'}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <ToastContainer />
      <h1 className="text-3xl font-bold mb-8">Swap Tokens</h1>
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

      <div className="card space-y-6">
        {/* From Token */}
        <div className="rounded-2xl border border-gray-700 bg-gray-800/60 p-4 space-y-3">
          <div className="flex items-center justify-between text-sm text-gray-400">
            <span>From</span>
            {account && tokenFrom && (
              <button
                className="text-xs text-primary-400 hover:text-primary-300 flex items-center gap-1"
                onClick={handleSelectMax}
              >
                Balance: {formattedFromBalance.toFixed(4)} <TokenSymbol type={tokenFrom.address} /> • MAX
              </button>
            )}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 rounded-2xl border border-gray-700 bg-gray-900/60 px-3 py-2">
              {tokenFrom ? (
                <TokenIcon symbol={tokenFrom.symbol} logoUrl={tokenFrom.logoUrl} size="sm" />
              ) : (
                <div className="h-6 w-6 rounded-full bg-gray-700 animate-pulse" />
              )}
              {tokensLoading ? (
                <span className="text-xs text-gray-400">Loading…</span>
              ) : tokens.length > 0 ? (
                <select
                  className="bg-transparent text-sm font-medium focus:outline-none"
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
                <span className="text-xs text-gray-400">No tokens</span>
              )}
            </div>
            <div className="flex-1">
              <input
                type="text"
                className="input w-full text-2xl"
                placeholder="0.0"
                value={amountIn}
                onChange={(e) => setAmountIn(e.target.value)}
              />
              {inlineError && (
                <p className="mt-1 text-xs text-red-400">{inlineError}</p>
              )}
            </div>
          </div>
        </div>

        {/* Swap Direction Arrow */}
        <div className="flex justify-center">
          <button
            className="rounded-full border border-gray-700 bg-gray-800/60 p-3 hover:bg-gray-700 transition-colors"
            onClick={handleFlipTokens}
            aria-label="Flip tokens"
          >
            <ArrowsRightLeftIcon className="h-5 w-5 text-gray-200" />
          </button>
        </div>

        {/* To Token */}
        <div className="rounded-2xl border border-gray-700 bg-gray-800/60 p-4 space-y-3">
          <div className="flex items-center justify-between text-sm text-gray-400">
            <span>To</span>
            {tokenTo && (
              <span>
                Est. Received
              </span>
            )}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 rounded-2xl border border-gray-700 bg-gray-900/60 px-3 py-2">
              {tokenTo ? (
                <TokenIcon symbol={tokenTo.symbol} logoUrl={tokenTo.logoUrl} size="sm" />
              ) : (
                <div className="h-6 w-6 rounded-full bg-gray-700 animate-pulse" />
              )}
              {tokensLoading ? (
                <span className="text-xs text-gray-400">Loading…</span>
              ) : tokens.length > 0 ? (
                <select
                  className="bg-transparent text-sm font-medium focus:outline-none"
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
                <span className="text-xs text-gray-400">No tokens</span>
              )}
            </div>
            <input
              type="text"
              className="input w-full text-2xl"
              placeholder="0.0"
              value={
                expectedOutRaw > BigInt(0) && tokenTo
                  ? formatSuiAmount(expectedOutRaw, tokenTo.decimals)
                  : ''
              }
              readOnly
            />
          </div>
        </div>


        {ammQuote && tokenFrom && tokenTo && (
          <div className="rounded-2xl border border-gray-700 bg-gray-900/60 p-4 space-y-2 text-sm text-gray-300">
            <div className="flex justify-between">
              <span>Ideal output (no fees)</span>
              <span className="font-mono">
                {formatSuiAmount(idealOutRaw, tokenTo.decimals)} {tokenTo.symbol}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Expected output (after fees)</span>
              <span className="font-mono">
                {formatSuiAmount(expectedOutRaw, tokenTo.decimals)} {tokenTo.symbol}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Price impact</span>
              <span className={priceImpact > 1 ? 'text-amber-400 font-mono' : 'font-mono'}>
                {priceImpact.toFixed(2)}%
              </span>
            </div>
            <div className="pt-2 border-t border-gray-700 mt-2 text-xs text-gray-400">
              <div className="flex justify-between">
                <span>LP fee</span>
                <span className="font-mono">
                  {formatSuiAmount(ammQuote.lpFeeIn, tokenFrom.decimals)} {tokenFrom.symbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Protocol fee</span>
                <span className="font-mono">
                  {formatSuiAmount(ammQuote.protocolFeeIn, tokenFrom.decimals)} {tokenFrom.symbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Creator fee</span>
                <span className="font-mono">
                  {formatSuiAmount(ammQuote.creatorFeeIn, tokenFrom.decimals)} {tokenFrom.symbol}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Quote Info */}
        {amountInNum > 0 && tokenTo && ammQuote && (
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
                {formatSuiAmount(minOutRaw, tokenTo.decimals)} {tokenTo.symbol}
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
                  (option.value === -1 && isCustomSlippage) ||
                  (option.value !== -1 && !isCustomSlippage && slippage === option.value)
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
                onClick={() => {
                  if (option.value === -1) {
                    setIsCustomSlippage(true);
                    setSlippage(parseFloat(customSlippage || '0.5') / 100 || 0.005);
                  } else {
                    setIsCustomSlippage(false);
                    setSlippage(option.value);
                  }
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
          {isCustomSlippage && (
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
          className={`btn-primary w-full ${loading ? 'opacity-80' : ''}`}
          onClick={handleSwap}
          disabled={isSwapDisabled}
        >
          {loading ? 'Swapping…' : buttonLabel}
        </button>
      </div>

      {/* Swap History */}
      <div className="card mt-8">
        <h2 className="text-xl font-bold mb-4">Recent Swaps</h2>
        {!poolId ? (
          <div className="text-center text-gray-400 py-8">
            Select a token pair with an active pool to view recent swaps.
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
