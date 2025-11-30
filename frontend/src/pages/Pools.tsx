import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SUI_CONFIG } from '../config/constants';
import { SuiClient } from '@mysten/sui.js/client';

type PoolSummary = {
  id: string;
  tokenX: string;
  tokenY: string;
  feeBps: number;
  reserveX?: number;
  reserveY?: number;
  tvl?: string;
};

export function Pools() {
  const client = new SuiClient({ url: SUI_CONFIG.rpcUrl });

  // Fetch pools from Factory object (pools vector of addresses)
  const { data: pools, isLoading, error } = useQuery<PoolSummary[]>({
    queryKey: ['pools', SUI_CONFIG.factoryId],
    queryFn: async () => {
      if (!SUI_CONFIG.factoryId) return [];
      const obj = await client.getObject({ id: SUI_CONFIG.factoryId, options: { showContent: true } });
      const content: any = obj.data?.content as any;
      if (!content || content.dataType !== 'moveObject') return [];
      const fields = content.fields as any;
      const poolsVec = (fields.pools || []) as Array<any>;
      // Each PoolInfo likely contains { id, token_x, token_y, fee_bps }
      const list: PoolSummary[] = poolsVec.map((pi: any) => ({
        id: pi.pool_id || pi.id || pi,
        tokenX: (pi.token_x_symbol || 'SUI'),
        tokenY: (pi.token_y_symbol || 'SUI'),
        feeBps: Number(pi.fee_bps ?? 30),
      }));
      return list;
    },
  });

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">Liquidity Pools</h1>
        <Link to="/create-pool" className="btn-primary">
          + Create Pool
        </Link>
      </div>

      {isLoading && (
        <div className="card text-center py-12">Loading pools...</div>
      )}
      {error && (
        <div className="card text-center py-12 text-red-400">Failed to load pools</div>
      )}

      <div className="grid gap-4">
        {!isLoading && (pools?.length ?? 0) === 0 ? (
          <div className="card text-center py-12">
            <p className="text-gray-400 mb-4">No pools found</p>
            <Link to="/create-pool" className="btn-primary">
              Create First Pool
            </Link>
          </div>
        ) : (
          (pools || []).map((pool) => (
            <Link key={pool.id} to={`/pools/${pool.id}`} className="card hover:border-primary-500 transition-colors">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-xl font-bold mb-2">
                    {pool.tokenX}/{pool.tokenY}
                  </h3>
                  <div className="flex gap-4 text-sm text-gray-400">
                    <span>Fee: {pool.feeBps / 100}%</span>
                    <span>TVL: {pool.tvl}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm text-gray-400 mb-1">Reserves</div>
                  <div className="font-mono text-sm">
                    {pool.reserveX ?? '—'} {pool.tokenX}
                  </div>
                  <div className="font-mono text-sm">
                    {pool.reserveY ?? '—'} {pool.tokenY}
                  </div>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
