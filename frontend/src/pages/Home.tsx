import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SuiClient } from '@mysten/sui.js/client';
import { SUI_CONFIG } from '../config/constants';
import { poolCache } from '../lib/poolDiscovery';
import { tokenRegistry } from '../lib/tokenRegistry';

export function Home() {
  const client = useMemo(() => new SuiClient({ url: SUI_CONFIG.rpcUrl }), []);

  const { data: stats } = useQuery({
    queryKey: ['protocol-stats'],
    queryFn: async () => {
      const pools = await poolCache.getPools(client);
      let tvl = 0;
      
      for (const pool of pools) {
        // Warm up cache
        const tX = await tokenRegistry.getToken(pool.tokenX);
        const tY = await tokenRegistry.getToken(pool.tokenY);
        
        const reserveX = Number(pool.reserveX) / Math.pow(10, tX?.decimals ?? 9);
        const reserveY = Number(pool.reserveY) / Math.pow(10, tY?.decimals ?? 9);
        
        // Simplified TVL: 2 * min(reserveX, reserveY) assuming 1:1 value ratio roughly
        // In a real app we'd need prices. This is just a rough activity metric.
        tvl += (reserveX + reserveY); // Just sum of tokens for now, treating as "units"
      }

      return {
        activePools: pools.length,
        tvl: tvl, 
        // Volume and LP positions would need an indexer
        volume24h: 0,
        lpPositions: 0
      };
    },
    refetchInterval: 30000,
  });

  return (
    <div className="max-w-6xl mx-auto">
      {/* Hero */}
      <div className="text-center py-16">
        <h1 className="text-5xl font-bold mb-4 bg-gradient-to-r from-primary-400 to-primary-600 bg-clip-text text-transparent">
          Sui AMM Protocol
        </h1>
        <p className="text-xl text-gray-400 mb-8">
          Next-generation decentralized exchange with LP NFTs and advanced slippage protection
        </p>
        <div className="flex gap-4 justify-center">
          <a href="/swap" className="btn-primary text-lg px-8 py-3">
            Launch App
          </a>
          <a href="/docs" className="btn-secondary text-lg px-8 py-3">
            Read Docs
          </a>
        </div>
      </div>

      {/* Features Grid */}
      <div className="grid md:grid-cols-3 gap-6 mt-16">
        <div className="card text-center">
          <div className="text-4xl mb-4">🔄</div>
          <h3 className="text-xl font-bold mb-2">Instant Swaps</h3>
          <p className="text-gray-400 text-sm">
            Trade tokens instantly with predictable pricing and triple-layer slippage protection
          </p>
        </div>

        <div className="card text-center">
          <div className="text-4xl mb-4">🎨</div>
          <h3 className="text-xl font-bold mb-2">LP NFTs</h3>
          <p className="text-gray-400 text-sm">
            Your liquidity positions as transferable NFTs with real-time metadata updates
          </p>
        </div>

        <div className="card text-center">
          <div className="text-4xl mb-4">💰</div>
          <h3 className="text-xl font-bold mb-2">Earn Fees</h3>
          <p className="text-gray-400 text-sm">
            Provide liquidity and earn swap fees with auto-compound option
          </p>
        </div>
      </div>

      {/* Stats */}
      <div className="card mt-16">
        <h2 className="text-2xl font-bold mb-6 text-center">Protocol Statistics</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div className="text-center">
            <p className="text-3xl font-bold text-primary-500">
              {stats?.tvl ? `~${stats.tvl.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : '$0'}
            </p>
            <p className="text-sm text-gray-400 mt-1">Total Liquidity (Units)</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-primary-500">{stats?.activePools ?? 0}</p>
            <p className="text-sm text-gray-400 mt-1">Active Pools</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-primary-500">—</p>
            <p className="text-sm text-gray-400 mt-1">24h Volume (Coming Soon)</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-primary-500">—</p>
            <p className="text-sm text-gray-400 mt-1">LP Positions (Coming Soon)</p>
          </div>
        </div>
      </div>

      {/* CTA */}
      <div className="card bg-gradient-to-r from-primary-600 to-primary-800 mt-16 text-center">
        <h2 className="text-3xl font-bold mb-4">Ready to get started?</h2>
        <p className="text-lg mb-6 opacity-90">
          Connect your wallet and start trading or providing liquidity
        </p>
        <a href="/swap" className="btn-primary bg-white text-primary-700 hover:bg-gray-100">
          Launch App →
        </a>
      </div>
    </div>
  );
}
