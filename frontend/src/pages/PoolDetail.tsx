import { useParams, Link } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SuiClient } from '@mysten/sui.js/client';
import { SUI_CONFIG } from '../config/constants';
import { parseSuiAmount, calculateRequiredY, calculateLPTokens } from '../lib/sui';
import { useSignAndExecuteTransaction } from '@mysten/dapp-kit';
import { buildAddLiquidityWithNFTTx, buildRemoveLiquidityTx } from '../lib/transactionBuilders';

export function PoolDetail() {
  const { poolId } = useParams();
  const [activeTab, setActiveTab] = useState('overview');

  const client = new SuiClient({ url: SUI_CONFIG.rpcUrl });
  const { data: poolObj } = useQuery({
    queryKey: ['pool', poolId],
    queryFn: async () => {
      if (!poolId) return null;
      const obj = await client.getObject({ id: poolId!, options: { showContent: true } });
      return obj.data?.content as any;
    },
  });

  const pool = useMemo(() => {
    const fields = (poolObj?.fields ?? {}) as any;
    return {
      id: poolId,
      tokenX: fields.token_x_symbol || fields.token_x_type?.split('::').pop() || 'Token X',
      tokenY: fields.token_y_symbol || fields.token_y_type?.split('::').pop() || 'Token Y',
      feeBps: Number(fields.fee_bps ?? 30),
      reserveX: Number(fields.reserve_x ?? 0),
      reserveY: Number(fields.reserve_y ?? 0),
      totalLP: Number(fields.total_lp ?? 0),
    };
  }, [poolObj, poolId]);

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
        <h1 className="text-3xl font-bold">
          {pool.tokenX}/{pool.tokenY} Pool
        </h1>
        <p className="text-gray-400">Fee Tier: {pool.feeBps / 100}%</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-gray-700">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={`px-4 py-2 font-medium transition-colors ${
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
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-400">Reserve {pool.tokenX}</p>
                <p className="text-2xl font-bold">{pool.reserveX.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-sm text-gray-400">Reserve {pool.tokenY}</p>
                <p className="text-2xl font-bold">{pool.reserveY.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-sm text-gray-400">Current Price</p>
                <p className="text-2xl font-bold">
                  {(pool.reserveY / pool.reserveX).toFixed(4)}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-400">K Value</p>
                <p className="text-2xl font-bold">
                  {(pool.reserveX * pool.reserveY).toExponential(2)}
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
  const [amountX, setAmountX] = useState('');
  const [amountY, setAmountY] = useState('');
  const [slippagePct, setSlippagePct] = useState(0.01); // 1%
  const [deadlineMin, setDeadlineMin] = useState(20);
  const [loading, setLoading] = useState(false);

  const requiredY = useMemo(() => {
    const ax = parseFloat(amountX) || 0;
    return calculateRequiredY(ax, pool.reserveX, pool.reserveY);
  }, [amountX, pool.reserveX, pool.reserveY]);

  const ratioTolerance = useMemo(() => {
    const ay = parseFloat(amountY) || 0;
    if (requiredY === 0 || ay === 0) return 0;
    return Math.abs((ay - requiredY) / requiredY) * 100;
  }, [amountY, requiredY]);

  const ratioOutOfBounds = ratioTolerance > 0.5;

  const lpEstimate = useMemo(() => {
    const ax = parseFloat(amountX) || 0;
    const ay = parseFloat(amountY) || 0;
    return calculateLPTokens(ax, ay, pool.reserveX, pool.reserveY, pool.totalLP);
  }, [amountX, amountY, pool.reserveX, pool.reserveY, pool.totalLP]);

  const onSubmit = () => {
    setLoading(true);
    try {
      const tx = buildAddLiquidityWithNFTTx({
        poolId: pool.id!,
        amountX: parseSuiAmount(amountX, 9),
        amountY: parseSuiAmount(amountY, 9),
        metadata: JSON.stringify({ note: 'added via UI', slippage: slippagePct, deadlineMin }),
      });
      signAndExecute(
        { transaction: tx },
        {
          onSuccess: (res: any) => {
            alert('Added liquidity successfully: ' + res.digest);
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
          <label className="text-sm text-gray-400">Deposit {pool.tokenX}</label>
          <input className="input" value={amountX} onChange={(e) => setAmountX(e.target.value)} placeholder="0.0" />
        </div>
        <div>
          <label className="text-sm text-gray-400">Deposit {pool.tokenY}</label>
          <input className="input" value={amountY} onChange={(e) => setAmountY(e.target.value)} placeholder="0.0" />
        </div>
        <div className={`text-sm ${ratioOutOfBounds ? 'text-red-400' : 'text-gray-400'}`}>
          Required ratio Y for X: <span className="font-mono">{requiredY?.toFixed(6)}</span>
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
  const [positionId, setPositionId] = useState('');
  const [percentToRemove, setPercentToRemove] = useState(50);
  const [slippagePct, setSlippagePct] = useState(0.01);
  const [deadlineMin, setDeadlineMin] = useState(20);
  const [loading, setLoading] = useState(false);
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
    setLoading(true);
    try {
      const tx = buildRemoveLiquidityTx({
        poolId: pool.id!,
        positionId: positionId,
        lpAmount: parseSuiAmount(String(lpAmountToRemove), 9),
        minX: parseSuiAmount(String(minX), 9),
        minY: parseSuiAmount(String(minY), 9),
      });
      signAndExecute(
        { transaction: tx },
        {
          onSuccess: (res: any) => {
            alert('Removed liquidity: ' + res.digest);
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
          <input className="input" value={positionId} onChange={(e) => setPositionId(e.target.value)} placeholder="0x..." />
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
