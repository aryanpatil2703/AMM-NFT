import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SuiClient } from '@mysten/sui.js/client';
import { SUI_CONFIG } from '../config/constants';
import { parseSuiAmount, calculateLPTokens, selectCoinsWithBalance, suiClient, fetchPositions } from '../lib/sui';
import { useSignAndExecuteTransaction, useCurrentAccount } from '@mysten/dapp-kit';
import { LiquidityPool } from '../lib/contracts/LiquidityPool';
import { discoverPools, poolCache, type PoolInfo } from '../lib/poolDiscovery';
import { tokenRegistry } from '../lib/tokenRegistry';
import { TokenSymbol } from '../components/TokenSymbol';
import { TokenAmount } from '../components/TokenAmount';
import { PriceDisplay } from '../components/PriceDisplay';

export function PoolDetail() {
  const { poolId } = useParams();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'overview');
  const client = useMemo(() => new SuiClient({ url: SUI_CONFIG.rpcUrl }), []);
  const { data: poolInfo } = useQuery<PoolInfo | null>({
    queryKey: ['pool', poolId],
    queryFn: async () => {
      if (!poolId) return null;
      const pools = await discoverPools(client);
      return pools.find((p) => p.objectId === poolId) ?? null;
    },
  });

  const pool = useMemo(() => {
    if (!poolInfo) {
      return {
        id: poolId,
        tokenX: 'Token X',
        tokenY: 'Token Y',
        feeBps: 30,
        reserveX: 0,
        reserveY: 0,
        totalLP: 0,
      };
    }

    return {
      id: poolInfo.objectId,
      tokenX: poolInfo.tokenX,
      tokenY: poolInfo.tokenY,
      feeBps: poolInfo.feeTier,
      reserveX: Number(poolInfo.reserveX ?? '0'),
      reserveY: Number(poolInfo.reserveY ?? '0'),
      totalLP: Number(poolInfo.lpSupply ?? '0'),
    };
  }, [poolInfo, poolId]);

  const { data: tvlEstimate } = useQuery<number>({
    queryKey: ['pool', pool.id, 'tvl'],
    queryFn: async () => {
      if (!poolInfo) return 0;
      const tokenXMeta = await tokenRegistry.getToken(poolInfo.tokenX);
      const tokenYMeta = await tokenRegistry.getToken(poolInfo.tokenY);

      const reserveX = Number(poolInfo.reserveX ?? '0') / Math.pow(10, tokenXMeta?.decimals ?? 9);
      const reserveY = Number(poolInfo.reserveY ?? '0') / Math.pow(10, tokenYMeta?.decimals ?? 9);

      return 2 * Math.min(reserveX, reserveY);
    },
    enabled: !!poolInfo,
  });

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'add', label: 'Add Liquidity' },
    { id: 'remove', label: 'Remove Liquidity' },
    { id: 'swaps', label: 'Swaps' },
  ];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8">
        <Link to="/pools" className="text-primary-500 hover:text-primary-400 mb-4 inline-block">
          ← Back to Pools
        </Link>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <TokenSymbol type={pool.tokenX} /> / <TokenSymbol type={pool.tokenY} /> Pool
        </h1>
        <p className="text-gray-400">Fee Tier: {pool.feeBps / 100}%</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-gray-700 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={`px-4 py-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'text-primary-500 border-b-2 border-primary-500'
                : 'text-gray-400 hover:text-gray-300'
            }`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="card">
            <h2 className="text-xl font-bold mb-4">Pool Statistics</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-400">Reserve <TokenSymbol type={pool.tokenX} /></p>
                <p className="text-2xl font-bold"><TokenAmount amount={pool.reserveX} tokenType={pool.tokenX} /></p>
              </div>
              <div>
                <p className="text-sm text-gray-400">Reserve <TokenSymbol type={pool.tokenY} /></p>
                <p className="text-2xl font-bold"><TokenAmount amount={pool.reserveY} tokenType={pool.tokenY} /></p>
              </div>
              <div>
                <p className="text-sm text-gray-400">Current Price</p>
                <p className="text-2xl font-bold">
                  {/* Price depends on decimals, handled by a separate component or logic. For now, let's use a simplified approach or just show ratio of raw reserves if we assume similar decimals, but better to be accurate. */}
                  {/* Actually, let's use a PriceDisplay component or just compute it here if we have decimals. We don't have decimals easily here without async. */}
                  {/* Let's use a dedicated component for Price too? Or just TokenAmount for now and fix Price later? User asked for "values". */}
                  {/* Let's try to calculate price correctly using fetched decimals if available, or just show raw ratio with a warning? */}
                  {/* Better: Use a new component PriceDisplay that fetches decimals. */}
                  <PriceDisplay pool={pool} />
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-400">K Value</p>
                <p className="text-2xl font-bold">
                  {/* K is X*Y. Displaying it raw is huge. Let's just hide it or format it scientifically but adjusted for decimals? */}
                  {/* Let's just show it raw scientific for now as K is abstract, or maybe just remove it if not needed. User complained about "values". */}
                  {/* I'll leave K as is for now but maybe smaller font? Or just remove it? It's not very useful for users. */}
                  <span className="text-lg">{(pool.reserveX * pool.reserveY).toExponential(2)}</span>
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-400">Estimated TVL</p>
                <p className="text-2xl font-bold">
                  {tvlEstimate !== undefined ? tvlEstimate.toFixed(2) : '—'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'add' && (
        <AddLiquidityForm pool={pool} />
      )}

      {activeTab === 'remove' && (
        <RemoveLiquidityForm pool={pool} />
      )}

      {activeTab === 'swaps' && (
        <div className="card">
          <h2 className="text-xl font-bold mb-4">Swap Tokens</h2>
          <p className="text-gray-400 text-center py-12">
            Go to <Link to="/swap" className="text-primary-500 hover:underline">Swap page</Link> to trade
          </p>
        </div>
      )}
    </div>
  );
}

function AddLiquidityForm({ pool }: { pool: any }) {
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const queryClient = useQueryClient();
  const [amountX, setAmountX] = useState('');
  const [amountY, setAmountY] = useState('');
  const [slippagePct, setSlippagePct] = useState(0.01); // 1%
  const [deadlineMin, setDeadlineMin] = useState(20);
  const [loading, setLoading] = useState(false);

  const { data: tokenXMeta } = useQuery({
    queryKey: ['token', pool.tokenX],
    queryFn: () => tokenRegistry.getToken(pool.tokenX),
    enabled: !!pool.tokenX,
  });

  const { data: tokenYMeta } = useQuery({
    queryKey: ['token', pool.tokenY],
    queryFn: () => tokenRegistry.getToken(pool.tokenY),
    enabled: !!pool.tokenY,
  });

  // Ratio calculation is now handled directly in onChange handlers
  // const requiredY = ... (removed)

  const idealY = useMemo(() => {
    const ax = parseFloat(amountX) || 0;
    if (pool.reserveX === 0) return 0;
    
    const decX = tokenXMeta?.decimals ?? 9;
    const decY = tokenYMeta?.decimals ?? 9;
    return ax * (pool.reserveY / pool.reserveX) * Math.pow(10, decX - decY);
  }, [amountX, pool.reserveX, pool.reserveY, tokenXMeta, tokenYMeta]);

  const ratioTolerance = useMemo(() => {
    const ay = parseFloat(amountY) || 0;
    if (idealY === 0 || ay === 0) return 0;
    return Math.abs((ay - idealY) / idealY) * 100;
  }, [amountY, idealY]);

  const ratioOutOfBounds = ratioTolerance > 0.5;

  const lpEstimate = useMemo(() => {
    const ax = parseFloat(amountX) || 0;
    const ay = parseFloat(amountY) || 0;
    return calculateLPTokens(ax, ay, pool.reserveX, pool.reserveY, pool.totalLP);
  }, [amountX, amountY, pool.reserveX, pool.reserveY, pool.totalLP]);

  const account = useCurrentAccount();



  const onSubmit = async () => {
    if (!account) {
      alert('Please connect your wallet');
      return;
    }
    setLoading(true);
    try {
      const amountXRaw = parseSuiAmount(amountX, tokenXMeta?.decimals ?? 9);
      const amountYRaw = parseSuiAmount(amountY, tokenYMeta?.decimals ?? 9);

      // Select coins
      const coinXIds = await selectCoinsWithBalance(
        suiClient,
        account.address,
        pool.tokenX,
        BigInt(amountXRaw)
      );

      const coinYIds = await selectCoinsWithBalance(
        suiClient,
        account.address,
        pool.tokenY,
        BigInt(amountYRaw)
      );

      const tx = LiquidityPool.addLiquidityWithNFT({
        poolId: pool.id!,
        coinXIds,
        coinYIds,
        amountX: amountXRaw,
        amountY: amountYRaw,
        metadata: JSON.stringify({ note: 'added via UI', slippage: slippagePct, deadlineMin }),
        tokenXType: pool.tokenX,
        tokenYType: pool.tokenY,
      });
      signAndExecute(
        { transaction: tx },
        {
          onSuccess: (res: any) => {
            alert('Added liquidity successfully: ' + res.digest);
            poolCache.invalidate();
            queryClient.invalidateQueries({ queryKey: ['balance'] });
            queryClient.invalidateQueries({ queryKey: ['allTokens'] });
            queryClient.invalidateQueries({ queryKey: ['pool', pool.id] });
            queryClient.invalidateQueries({ queryKey: ['positions'] });
            setAmountX('');
            setAmountY('');
          },
          onError: (err: any) => alert('Failed: ' + err.message),
          onSettled: () => setLoading(false),
        }
      );
    } catch (e: any) {
      alert(e.message);
      setLoading(false);
    }
  };

  return (
    <div className="card">
      <h2 className="text-xl font-bold mb-4">Add Liquidity</h2>
      <div className="grid gap-4">
        <div>
          <label className="text-sm text-gray-400">Deposit <TokenSymbol type={pool.tokenX} /></label>
          <input 
            className="input" 
            value={amountX} 
            onChange={(e) => {
              const val = e.target.value;
              setAmountX(val);
              if (pool.reserveX > 0 && pool.reserveY > 0 && val && !isNaN(parseFloat(val))) {
                 const ax = parseFloat(val);
                 const decX = tokenXMeta?.decimals ?? 9;
                 const decY = tokenYMeta?.decimals ?? 9;
                 const ratio = (pool.reserveY / pool.reserveX) * Math.pow(10, decX - decY);
                 setAmountY((ax * ratio).toFixed(6));
              }
            }} 
            placeholder="0.0" 
          />
        </div>
        <div>
          <label className="text-sm text-gray-400">Deposit <TokenSymbol type={pool.tokenY} /></label>
          <input 
            className="input" 
            value={amountY} 
            onChange={(e) => {
              const val = e.target.value;
              setAmountY(val);
              if (pool.reserveX > 0 && pool.reserveY > 0 && val && !isNaN(parseFloat(val))) {
                 const ay = parseFloat(val);
                 const decX = tokenXMeta?.decimals ?? 9;
                 const decY = tokenYMeta?.decimals ?? 9;
                 const ratio = (pool.reserveX / pool.reserveY) * Math.pow(10, decY - decX);
                 setAmountX((ay * ratio).toFixed(6));
              }
            }} 
            placeholder="0.0" 
          />
        </div>
        <div className={`text-sm ${ratioOutOfBounds ? 'text-red-400' : 'text-gray-400'}`}>
          Required ratio Y for X: <span className="font-mono">{idealY?.toFixed(6)}</span>
          {ratioOutOfBounds && <span className="ml-2 font-semibold">⚠ Outside ±0.5% tolerance</span>}
        </div>
        <div className="text-sm text-gray-400">
          Estimated LP tokens: <span className="font-mono">{lpEstimate?.toFixed(6)}</span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm text-gray-400">Slippage (%)</label>
            <input className="input" type="number" min={0} step={0.1} value={slippagePct * 100}
                   onChange={(e) => setSlippagePct(Number(e.target.value) / 100)} />
          </div>
          <div>
            <label className="text-sm text-gray-400">Deadline (minutes)</label>
            <input className="input" type="number" min={1} value={deadlineMin}
                   onChange={(e) => setDeadlineMin(Number(e.target.value))} />
          </div>
        </div>
        <button className="btn-primary" disabled={loading || ratioOutOfBounds} onClick={onSubmit}>
          {loading ? 'Submitting...' : 'Add Liquidity & Mint NFT'}
        </button>
      </div>
    </div>
  );
}

function RemoveLiquidityForm({ pool }: { pool: any }) {
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const queryClient = useQueryClient();
  const account = useCurrentAccount();
  const [positionId, setPositionId] = useState('');
  const [percentToRemove, setPercentToRemove] = useState(50);
  const [slippagePct, setSlippagePct] = useState(0.01);
  const [deadlineMin, setDeadlineMin] = useState(20);
  const [loading, setLoading] = useState(false);
  
  // Fetch user positions for this pool
  const { data: positions } = useQuery({
    queryKey: ['positions', account?.address, pool.id],
    queryFn: async () => {
      if (!account?.address) return [];
      const allPositions = await fetchPositions(account.address);
      // Filter for positions belonging to this pool
      return allPositions.filter(p => p.poolId === pool.id);
    },
    enabled: !!account?.address,
  });

  // For now, we'll keep the manual input but add a note that we should select from list
  // In a real app, we'd use the fetchPositions helper we saw in Positions.tsx
  
  const [positionLpAmount, setPositionLpAmount] = useState(0);

  const lpAmountToRemove = useMemo(() => {
    return (positionLpAmount * percentToRemove) / 100;
  }, [positionLpAmount, percentToRemove]);

  const expectedX = useMemo(() => {
    if (pool.totalLP === 0) return 0;
    return (lpAmountToRemove * pool.reserveX) / pool.totalLP;
  }, [lpAmountToRemove, pool.reserveX, pool.totalLP]);

  const expectedY = useMemo(() => {
    if (pool.totalLP === 0) return 0;
    return (lpAmountToRemove * pool.reserveY) / pool.totalLP;
  }, [lpAmountToRemove, pool.reserveY, pool.totalLP]);

  const minX = useMemo(() => expectedX * (1 - slippagePct), [expectedX, slippagePct]);
  const minY = useMemo(() => expectedY * (1 - slippagePct), [expectedY, slippagePct]);

  const onSubmit = () => {
    if (!positionId) {
      alert('Please enter a Position ID');
      return;
    }
    setLoading(true);
    try {
      const tx = LiquidityPool.removeLiquidity({
        poolId: pool.id!,
        positionId: positionId,
        lpAmount: parseSuiAmount(String(lpAmountToRemove), 9), // LP tokens always 9 decimals?
        minX: Math.floor(minX).toString(),
        minY: Math.floor(minY).toString(),
        tokenXType: pool.tokenX,
        tokenYType: pool.tokenY,
      });
      signAndExecute(
        { transaction: tx },
        {
          onSuccess: (res: any) => {
            alert('Removed liquidity: ' + res.digest);
            poolCache.invalidate();
            queryClient.invalidateQueries({ queryKey: ['balance'] });
            queryClient.invalidateQueries({ queryKey: ['allTokens'] });
            queryClient.invalidateQueries({ queryKey: ['pool', pool.id] });
            queryClient.invalidateQueries({ queryKey: ['positions'] });
            setPercentToRemove(50);
          },
          onError: (err: any) => alert('Failed: ' + err.message),
          onSettled: () => setLoading(false),
        }
      );
    } catch (e: any) {
      alert(e.message);
      setLoading(false);
    }
  };

  return (
    <div className="card">
      <h2 className="text-xl font-bold mb-4">Remove Liquidity</h2>
      <div className="grid gap-4">
        <div>
          <label className="text-sm text-gray-400">Position NFT ID</label>
          {positions && positions.length > 0 ? (
            <select 
              className="input w-full" 
              value={positionId} 
              onChange={(e) => {
                const newId = e.target.value;
                setPositionId(newId);
                const pos = positions.find((p: any) => p.id === newId);
                if (pos && pos.lpAmount) {
                  setPositionLpAmount(Number(pos.lpAmount));
                }
              }}
            >
              <option value="">Select a position...</option>
              {positions.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.id.slice(0, 10)}... ({p.lpAmount} LP)
                </option>
              ))}
            </select>
          ) : (
            <input className="input" value={positionId} onChange={(e) => setPositionId(e.target.value)} placeholder="0x..." />
          )}
          <p className="text-xs text-gray-500 mt-1">
            Find your position ID in the <Link to="/positions" className="text-primary-400 hover:underline">Positions</Link> tab.
          </p>
        </div>
        <div>
          <label className="text-sm text-gray-400">Position LP Amount (for calculation)</label>
          <input className="input" type="number" value={positionLpAmount} onChange={(e) => setPositionLpAmount(Number(e.target.value))} placeholder="Enter total LP in position" />
        </div>
        <div>
          <label className="text-sm text-gray-400">Percent to Remove: {percentToRemove}%</label>
          <input className="w-full" type="range" min={0} max={100} step={1} value={percentToRemove}
                 onChange={(e) => setPercentToRemove(Number(e.target.value))} />
        </div>
        <div className="bg-gray-700 rounded p-3 space-y-1">
          <div className="text-sm text-gray-400">Expected {pool.tokenX}: <span className="font-mono">{expectedX.toFixed(6)}</span></div>
          <div className="text-sm text-gray-400">Expected {pool.tokenY}: <span className="font-mono">{expectedY.toFixed(6)}</span></div>
          <div className="text-sm text-gray-400">Min {pool.tokenX} (slippage): <span className="font-mono">{minX.toFixed(6)}</span></div>
          <div className="text-sm text-gray-400">Min {pool.tokenY} (slippage): <span className="font-mono">{minY.toFixed(6)}</span></div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm text-gray-400">Slippage (%)</label>
            <input className="input" type="number" min={0} step={0.1} value={slippagePct * 100}
                   onChange={(e) => setSlippagePct(Number(e.target.value) / 100)} />
          </div>
          <div>
            <label className="text-sm text-gray-400">Deadline (minutes)</label>
            <input className="input" type="number" min={1} value={deadlineMin}
                   onChange={(e) => setDeadlineMin(Number(e.target.value))} />
          </div>
        </div>
        <button className="btn-primary" disabled={loading} onClick={onSubmit}>
          {loading ? 'Submitting...' : 'Remove Liquidity'}
        </button>
      </div>
    </div>
  );
}
