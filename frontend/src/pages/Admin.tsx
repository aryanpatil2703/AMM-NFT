import { useCurrentAccount } from '@mysten/dapp-kit';

export function Admin() {
  const account = useCurrentAccount();

  // Check if user is admin (factory owner)
  const isAdmin = account?.address === '0x78815e4763c49bdd42cb7bdbfb31569dfe0130b35008d06493bede7d36397d0c';

  if (!account) {
    return (
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Admin Panel</h1>
        <div className="card text-center py-12">
          <p className="text-gray-400">Connect your wallet to access admin panel</p>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Admin Panel</h1>
        <div className="card text-center py-12">
          <p className="text-red-400">⚠️ Access Denied</p>
          <p className="text-gray-400 mt-2">This area is restricted to factory owners</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-8">Admin Panel</h1>

      {/* Protocol Fees */}
      <div className="card mb-6">
        <h2 className="text-xl font-bold mb-4">Protocol Fees</h2>
        <div className="space-y-4">
          <div className="bg-gray-700 rounded-lg p-4">
            <div className="flex justify-between items-center mb-2">
              <span className="text-gray-400">Total Protocol Fees Collected</span>
              <span className="text-2xl font-bold">$0</span>
            </div>
            <button className="btn-primary w-full mt-4">
              Claim All Protocol Fees
            </button>
          </div>
        </div>
      </div>

      {/* Pool Management */}
      <div className="card mb-6">
        <h2 className="text-xl font-bold mb-4">Pool Management</h2>
        <div className="text-center text-gray-400 py-8">
          No pools to manage yet
        </div>
      </div>

      {/* System Stats */}
      <div className="card">
        <h2 className="text-xl font-bold mb-4">System Statistics</h2>
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-gray-700 rounded-lg p-4">
            <p className="text-sm text-gray-400">Total Pools</p>
            <p className="text-2xl font-bold">0</p>
          </div>
          <div className="bg-gray-700 rounded-lg p-4">
            <p className="text-sm text-gray-400">Total TVL</p>
            <p className="text-2xl font-bold">$0</p>
          </div>
          <div className="bg-gray-700 rounded-lg p-4">
            <p className="text-sm text-gray-400">24h Volume</p>
            <p className="text-2xl font-bold">$0</p>
          </div>
          <div className="bg-gray-700 rounded-lg p-4">
            <p className="text-sm text-gray-400">Total LP Positions</p>
            <p className="text-2xl font-bold">0</p>
          </div>
        </div>
      </div>
    </div>
  );
}
