import { Link } from 'react-router-dom';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SuiClient } from '@mysten/sui.js/client';
import { SUI_CONFIG } from '../config/constants';
import { poolCache, type PoolInfo } from '../lib/poolDiscovery';
import { tokenRegistry } from '../lib/tokenRegistry';
import { TokenSymbol } from '../components/TokenSymbol';
import { TokenAmount } from '../components/TokenAmount';

export function Pools() {
  const client = useMemo(() => new SuiClient({ url: SUI_CONFIG.rpcUrl }), []);

  const { data: pools, isLoading, error } = useQuery<PoolInfo[]>({
    queryKey: ['pools', 'all'],
    queryFn: async () => {
      const discovered = await poolCache.getPools(client);

      // Warm token metadata cache and estimate TVL (SUI-denominated heuristic)
      for (const pool of discovered) {
        void tokenRegistry.getToken(pool.tokenX);
        void tokenRegistry.getToken(pool.tokenY);
      }

      return discovered;
    },
  });

  const { data: tvlMap } = useQuery<Record<string, number>>({
    queryKey: ['pools', 'tvl'],
    queryFn: async () => {
      const result: Record<string, number> = {};
      const list = (await poolCache.getPools(client)) || [];

      for (const pool of list) {
        const tokenXMeta = await tokenRegistry.getToken(pool.tokenX);
        const tokenYMeta = await tokenRegistry.getToken(pool.tokenY);

        const reserveX = Number(pool.reserveX ?? '0') / Math.pow(10, tokenXMeta?.decimals ?? 9);
        const reserveY = Number(pool.reserveY ?? '0') / Math.pow(10, tokenYMeta?.decimals ?? 9);

        // Simple heuristic: assume both tokens roughly equal in value and express TVL as 2 * min(reserveX, reserveY)
        const tvl = 2 * Math.min(reserveX, reserveY);
        result[pool.objectId] = tvl;
      }

      return result;
    },
    enabled: !!pools && pools.length > 0,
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
            <Link key={pool.objectId} to={`/pools/${pool.objectId}`} className="card hover:border-primary-500 transition-colors">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-xl font-bold mb-2 flex items-center gap-2">
                    <TokenSymbol type={pool.tokenX} /> / <TokenSymbol type={pool.tokenY} />
                  </h3>
                  <div className="flex gap-4 text-sm text-gray-400">
                    <span>Fee: {pool.feeTier / 100}%</span>
                    <span>
                      TVL: {tvlMap && tvlMap[pool.objectId] ? `${tvlMap[pool.objectId].toFixed(2)} (est.)` : '—'}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm text-gray-400 mb-1">Reserves</div>
                  <div className="font-mono text-sm">
                    <TokenAmount amount={pool.reserveX ?? '0'} tokenType={pool.tokenX} /> <TokenSymbol type={pool.tokenX} />
                  </div>
                  <div className="font-mono text-sm">
                    <TokenAmount amount={pool.reserveY ?? '0'} tokenType={pool.tokenY} /> <TokenSymbol type={pool.tokenY} />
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
