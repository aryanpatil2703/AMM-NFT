import { useCurrentAccount } from '@mysten/dapp-kit';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchPositions, shortenAddress } from '../lib/sui';

export function Positions() {
  const account = useCurrentAccount();

  const { data: positions = [], isLoading } = useQuery({
    queryKey: ['positions', account?.address],
    queryFn: () => (account ? fetchPositions(account.address) : Promise.resolve([])),
    enabled: !!account,
  });

  if (!account) {
    return (
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">My LP Positions</h1>
        <div className="card text-center py-12">
          <p className="text-gray-400 mb-4">Connect your wallet to view your LP positions</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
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
                  <p className="text-sm text-gray-400">Pool: {shortenAddress(position.poolId || '')}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-400">Position Value</p>
                  <p className="text-2xl font-bold">{position.lpAmount || '—'}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
