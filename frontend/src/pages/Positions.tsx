import { useCurrentAccount } from '@mysten/dapp-kit';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SuiClient } from '@mysten/sui.js/client';
import { SUI_CONFIG } from '../config/constants';
import { poolCache } from '../lib/poolDiscovery';
import { shortenAddress } from '../lib/sui';
import { TokenSymbol } from '../components/TokenSymbol';
import { TokenAmount } from '../components/TokenAmount';

export function Positions() {
  const account = useCurrentAccount();

  const client = new SuiClient({ url: SUI_CONFIG.rpcUrl });

  const { data: positions = [], isLoading } = useQuery({
    queryKey: ['positions', account?.address],
    queryFn: async () => {
      if (!account) return [];

      const owner = account.address;

      const nfts = await client.getOwnedObjects({
        owner,
        filter: {
          StructType: `${SUI_CONFIG.packageId}::LPPositionNFT::LPPosition`,
        },
        options: {
          showType: true,
          showContent: true,
        },
      });

      if (!nfts.data.length) return [];

      const pools = await poolCache.getPools(client);

      return nfts.data
        .map((obj) => {
          const id = obj.data?.objectId;
          const content = obj.data?.content as any;

          if (!id || !content || content.dataType !== 'moveObject') return null;

          const fields = content.fields as any;

          const poolId = String(fields.pool_id ?? '');
          const lpAmount = Number(fields.lp_amount ?? 0);
          const initialX = Number(fields.initial_x ?? 0);
          const initialY = Number(fields.initial_y ?? 0);
          const recordedAccruedX = Number(fields.recorded_accrued_x ?? 0);
          const recordedAccruedY = Number(fields.recorded_accrued_y ?? 0);

          const pool = pools.find((p) => p.objectId === poolId);
          if (!pool) return null;

          const reserveX = Number(pool.reserveX ?? 0);
          const reserveY = Number(pool.reserveY ?? 0);
          const totalLp = Number(pool.lpSupply ?? 0);

          if (!totalLp || !reserveX || !reserveY || !lpAmount) return null;

          const share = lpAmount / totalLp;
          const currentX = share * reserveX;
          const currentY = share * reserveY;

          const currentValue = currentX + currentY;
          const initialValue = initialX + initialY;

          const valueChange = currentValue - initialValue;
          const valueChangePct = initialValue > 0 ? (valueChange / initialValue) * 100 : 0;

          const unclaimedFeesX = Math.max(0, currentX - (initialX + recordedAccruedX));
          const unclaimedFeesY = Math.max(0, currentY - (initialY + recordedAccruedY));

          return {
            id,
            poolId,
            lpAmount,
            tokenXType: pool.tokenX,
            tokenYType: pool.tokenY,
            currentX,
            currentY,
            initialX,
            initialY,
            currentValue,
            initialValue,
            valueChange,
            valueChangePct,
            unclaimedFeesX,
            unclaimedFeesY,
          };
        })
        .filter(Boolean);
    },
    enabled: !!account,
  });

  if (!account) {
    return (
      <div className="max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">My LP Positions</h1>
        <div className="card text-center py-12">
          <p className="text-gray-400 mb-4">Connect your wallet to view your LP positions</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">My LP Positions</h1>
        <Link to="/pools" className="btn-primary">
          + Add Liquidity
        </Link>
      </div>

      {isLoading ? (
        <div className="card text-center py-12">
          <p className="text-gray-400 mb-2">Loading your positions…</p>
        </div>
      ) : positions.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-gray-400 mb-4">You don't have any LP positions yet</p>
          <Link to="/pools" className="btn-primary">
            Explore Pools
          </Link>
        </div>
      ) : (
        <div className="grid gap-4">
          {positions.map((position: any) => (
            <Link
              key={position.id}
              to={`/positions/${position.id}`}
              className="card hover:border-primary-500 transition-colors"
            >
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-xl font-bold mb-2">
                    Position #{position.id.slice(0, 8)}
                  </h3>
                  <p className="text-sm text-gray-400">
                    Pool: {shortenAddress(position.poolId || '')}
                  </p>
                  <p className="text-sm text-gray-400 mt-1 flex items-center gap-1">
                    <TokenSymbol type={position.tokenXType} /> / <TokenSymbol type={position.tokenYType} />
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-400">Current Value</p>
                  <p className="text-2xl font-bold">
                    {/* Value is sum of X and Y, but they might have different decimals. 
                        Ideally we should show X and Y separately or normalized to USD.
                        For now, let's show them separately as "X + Y" is misleading if decimals differ.
                        But the UI design expects a single value.
                        Let's show: "X + Y" formatted.
                    */}
                    <div className="flex flex-col items-end">
                      <span className="text-lg"><TokenAmount amount={position.currentX} tokenType={position.tokenXType} /> <TokenSymbol type={position.tokenXType} /></span>
                      <span className="text-lg">+ <TokenAmount amount={position.currentY} tokenType={position.tokenYType} /> <TokenSymbol type={position.tokenYType} /></span>
                    </div>
                  </p>
                  <p className="text-sm text-gray-400 mt-1">
                    PnL: {position.valueChange >= 0 ? '+' : ''}
                    {position.valueChangePct.toFixed(2)}%
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    Unclaimed: <TokenAmount amount={position.unclaimedFeesX} tokenType={position.tokenXType} /> <TokenSymbol type={position.tokenXType} /> /{' '}
                    <TokenAmount amount={position.unclaimedFeesY} tokenType={position.tokenYType} /> <TokenSymbol type={position.tokenYType} />
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
