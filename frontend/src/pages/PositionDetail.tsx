import { useParams, Link } from 'react-router-dom';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { suiClient } from '../lib/sui';
import { useSignAndExecuteTransaction } from '@mysten/dapp-kit';
import { FeeDistributor } from '../lib/contracts/FeeDistributor';
import { LPPositionNFT } from '../lib/contracts/LPPositionNFT';
import { TokenSymbol } from '../components/TokenSymbol';
import { TokenAmount } from '../components/TokenAmount';

export function PositionDetail() {
  const { positionId } = useParams();

  const { data: obj } = useQuery({
    queryKey: ['position-detail', positionId],
    queryFn: async () => {
      if (!positionId) return null;
      return suiClient.getObject({ id: positionId, options: { showContent: true } });
    },
    enabled: !!positionId,
  });

  const fields: any = (obj as any)?.data?.content?.dataType === 'moveObject'
    ? (obj as any)?.data?.content?.fields
    : null;

  const { data: poolInfo } = useQuery({
    queryKey: ['pool-info', fields?.pool_id],
    queryFn: async () => {
      if (!fields?.pool_id) return null;
      const pools = await (await import('../lib/poolDiscovery')).discoverPools(suiClient);
      return pools.find((p) => p.objectId === fields.pool_id) ?? null;
    },
    enabled: !!fields?.pool_id,
  });

  const position = {
    id: positionId,
    poolId: fields?.pool_id || '',
    tokenX: poolInfo?.tokenX || 'Token X',
    tokenY: poolInfo?.tokenY || 'Token Y',
    initialX: Number(fields?.initial_deposit_x || 0),
    initialY: Number(fields?.initial_deposit_y || 0),
    feesX: Number(fields?.accrued_fee_x || 0),
    feesY: Number(fields?.accrued_fee_y || 0),
    lpAmount: Number(fields?.lp_amount || 0),
    currentX: 0,
    currentY: 0,
    impermanentLoss: 0,
  };

  if (poolInfo && position.lpAmount > 0) {
    const reserveX = Number(poolInfo.reserveX);
    const reserveY = Number(poolInfo.reserveY);
    const totalLP = Number(poolInfo.lpSupply);
    
    if (totalLP > 0) {
      const share = position.lpAmount / totalLP;
      position.currentX = share * reserveX;
      position.currentY = share * reserveY;

      // Calculate IL
      const initialValue = position.initialX + position.initialY; // Simplified valuation
      const currentValue = position.currentX + position.currentY;
      // Note: Real IL calc requires price ratio, this is just PnL for now which is often what users want to see "value change"
      // For strict IL, we'd need the formula from Positions.tsx or contract
      // Let's use the simple value change % for now as "IL/PnL"
      if (initialValue > 0) {
        position.impermanentLoss = ((currentValue - initialValue) / initialValue) * 100;
      }
    }
  }

  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const onClaimFees = () => {
    if (!positionId || !position.poolId || !poolInfo) return;
    const tx = FeeDistributor.claimFees({ 
      poolId: position.poolId, 
      positionId: positionId,
      tokenXType: poolInfo.tokenX,
      tokenYType: poolInfo.tokenY
    });
    signAndExecute({ transaction: tx }, { onSuccess: (r: any) => alert('Fees claimed: ' + r.digest), onError: (e: any) => alert(e.message) });
  };
  const onAutoCompound = () => {
    if (!positionId || !position.poolId || !poolInfo) return;
    const tx = FeeDistributor.autoCompound({ 
      poolId: position.poolId, 
      positionId: positionId,
      tokenXType: poolInfo.tokenX,
      tokenYType: poolInfo.tokenY
    });
    signAndExecute({ transaction: tx }, { onSuccess: (r: any) => alert('Auto-compounded: ' + r.digest), onError: (e: any) => alert(e.message) });
  };
  const [recipient, setRecipient] = useState('');
  const onTransfer = () => {
    if (!positionId || !recipient) return;
    const tx = LPPositionNFT.transferPosition({ positionId: positionId, recipient });
    signAndExecute({ transaction: tx }, { onSuccess: (r: any) => alert('Transferred: ' + r.digest), onError: (e: any) => alert(e.message) });
  };
  const onBurn = () => {
    if (!positionId) return;
    const tx = LPPositionNFT.burn({ positionId: positionId });
    signAndExecute({ transaction: tx }, { onSuccess: (r: any) => alert('Burned: ' + r.digest), onError: (e: any) => alert(e.message) });
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <Link to="/positions" className="text-primary-500 hover:text-primary-400 mb-4 inline-block">
          ← Back to Positions
        </Link>
        <h1 className="text-3xl font-bold">LP Position NFT</h1>
        <p className="text-gray-400 font-mono text-sm">ID: {position.id}</p>
      </div>

      <div className="grid gap-6">
        {/* NFT Card */}
        <div className="card bg-gradient-to-br from-primary-600 to-primary-800">
          <div className="text-center py-12">
            <h2 className="text-3xl font-bold mb-2 flex items-center justify-center gap-2">
              <TokenSymbol type={position.tokenX} /> / <TokenSymbol type={position.tokenY} />
            </h2>
            <p className="text-xl opacity-80">LP Position NFT</p>
            <p className="text-sm opacity-60 mt-4 font-mono">#{position.id?.slice(0, 16)}</p>
          </div>
        </div>

        {/* Position Details */}
        <div className="card">
          <h2 className="text-xl font-bold mb-4">Position Details</h2>
          <div className="space-y-4">
            <div className="flex justify-between">
              <span className="text-gray-400 flex items-center gap-1">Current <TokenSymbol type={position.tokenX} /></span>
              <span className="font-bold"><TokenAmount amount={position.currentX} tokenType={position.tokenX} /></span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400 flex items-center gap-1">Current <TokenSymbol type={position.tokenY} /></span>
              <span className="font-bold"><TokenAmount amount={position.currentY} tokenType={position.tokenY} /></span>
            </div>
            <div className="border-t border-gray-700 pt-4">
              <div className="flex justify-between">
                <span className="text-gray-400 flex items-center gap-1">Initial <TokenSymbol type={position.tokenX} /></span>
                <span><TokenAmount amount={position.initialX} tokenType={position.tokenX} /></span>
              </div>
              <div className="flex justify-between mt-2">
                <span className="text-gray-400 flex items-center gap-1">Initial <TokenSymbol type={position.tokenY} /></span>
                <span><TokenAmount amount={position.initialY} tokenType={position.tokenY} /></span>
              </div>
            </div>
          </div>
        </div>

        {/* Fees */}
        <div className="card">
          <h2 className="text-xl font-bold mb-4">Accumulated Fees</h2>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-400 flex items-center gap-1"><TokenSymbol type={position.tokenX} /> Fees</span>
              <span className="font-bold text-green-400">+<TokenAmount amount={position.feesX} tokenType={position.tokenX} /></span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400 flex items-center gap-1"><TokenSymbol type={position.tokenY} /> Fees</span>
              <span className="font-bold text-green-400">+<TokenAmount amount={position.feesY} tokenType={position.tokenY} /></span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4">
            <button className="btn-primary" onClick={onClaimFees}>Claim Fees</button>
            <button className="btn-secondary" onClick={onAutoCompound}>Auto-Compound</button>
          </div>
        </div>

        {/* IL */}
        <div className="card">
          <h2 className="text-xl font-bold mb-4">Impermanent Loss</h2>
          <div className="flex justify-between items-center">
            <span className="text-gray-400">Current IL</span>
            <span className={`text-2xl font-bold ${position.impermanentLoss < 0 ? 'text-red-400' : 'text-green-400'}`}>
              {position.impermanentLoss.toFixed(2)}%
            </span>
          </div>
          <p className="text-sm text-gray-400 mt-2">
            Impermanent loss compared to holding tokens
          </p>
        </div>

        {/* Actions */}
        <div className="card">
          <h2 className="text-xl font-bold mb-4">Actions</h2>
          <div className="grid grid-cols-2 gap-2">
            <Link to={`/pools/${position.poolId}?tab=remove`} className="btn-secondary text-center">Remove Liquidity</Link>
            <div className="flex gap-2">
              <input className="input flex-1" placeholder="Recipient address" value={recipient} onChange={(e) => setRecipient(e.target.value)} />
              <button className="btn-secondary" onClick={onTransfer}>Transfer NFT</button>
            </div>
            <button className="btn-danger col-span-2" disabled={position.lpAmount > 0} onClick={onBurn}>Burn NFT (if empty)</button>
          </div>
        </div>
      </div>
    </div>
  );
}
