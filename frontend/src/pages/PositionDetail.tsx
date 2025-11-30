import { useParams, Link } from 'react-router-dom';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { suiClient } from '../lib/sui';
import { useSignAndExecuteTransaction } from '@mysten/dapp-kit';
import { buildClaimFeesTx, buildAutoCompoundTx, buildTransferNFTTx, buildBurnNFTTx } from '../lib/transactionBuilders';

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

  const position = {
    id: positionId,
    poolId: fields?.pool?.id || '',
    tokenX: fields?.token_x_symbol || 'Token X',
    tokenY: fields?.token_y_symbol || 'Token Y',
    currentX: Number(fields?.current_x || 0),
    currentY: Number(fields?.current_y || 0),
    initialX: Number(fields?.initial_x || 0),
    initialY: Number(fields?.initial_y || 0),
    feesX: Number(fields?.fees_x || 0),
    feesY: Number(fields?.fees_y || 0),
    lpAmount: Number(fields?.lp_amount || 0),
    impermanentLoss: Number(fields?.impermanent_loss || 0),
  };

  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const onClaimFees = () => {
    if (!positionId || !position.poolId) return;
    const tx = buildClaimFeesTx({ poolId: position.poolId, positionId: positionId });
    signAndExecute({ transaction: tx }, { onSuccess: (r: any) => alert('Fees claimed: ' + r.digest), onError: (e: any) => alert(e.message) });
  };
  const onAutoCompound = () => {
    if (!positionId || !position.poolId) return;
    const tx = buildAutoCompoundTx({ poolId: position.poolId, positionId: positionId });
    signAndExecute({ transaction: tx }, { onSuccess: (r: any) => alert('Auto-compounded: ' + r.digest), onError: (e: any) => alert(e.message) });
  };
  const [recipient, setRecipient] = useState('');
  const onTransfer = () => {
    if (!positionId || !recipient) return;
    const tx = buildTransferNFTTx({ positionId: positionId, recipient });
    signAndExecute({ transaction: tx }, { onSuccess: (r: any) => alert('Transferred: ' + r.digest), onError: (e: any) => alert(e.message) });
  };
  const onBurn = () => {
    if (!positionId) return;
    const tx = buildBurnNFTTx({ positionId: positionId });
    signAndExecute({ transaction: tx }, { onSuccess: (r: any) => alert('Burned: ' + r.digest), onError: (e: any) => alert(e.message) });
  };

  return (
    <div className="max-w-4xl mx-auto">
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
            <h2 className="text-3xl font-bold mb-2">
              {position.tokenX}/{position.tokenY}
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
              <span className="text-gray-400">Current {position.tokenX}</span>
              <span className="font-bold">{position.currentX.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Current {position.tokenY}</span>
              <span className="font-bold">{position.currentY.toLocaleString()}</span>
            </div>
            <div className="border-t border-gray-700 pt-4">
              <div className="flex justify-between">
                <span className="text-gray-400">Initial {position.tokenX}</span>
                <span>{position.initialX.toLocaleString()}</span>
              </div>
              <div className="flex justify-between mt-2">
                <span className="text-gray-400">Initial {position.tokenY}</span>
                <span>{position.initialY.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Fees */}
        <div className="card">
          <h2 className="text-xl font-bold mb-4">Accumulated Fees</h2>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-400">{position.tokenX} Fees</span>
              <span className="font-bold text-green-400">+{position.feesX}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">{position.tokenY} Fees</span>
              <span className="font-bold text-green-400">+{position.feesY}</span>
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
            <Link to={`/pools/${position.poolId}`} className="btn-secondary text-center">Remove Liquidity</Link>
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
