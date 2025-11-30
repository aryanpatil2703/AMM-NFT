export function Home() {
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
            <p className="text-3xl font-bold text-primary-500">$0</p>
            <p className="text-sm text-gray-400 mt-1">Total Value Locked</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-primary-500">0</p>
            <p className="text-sm text-gray-400 mt-1">Active Pools</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-primary-500">$0</p>
            <p className="text-sm text-gray-400 mt-1">24h Volume</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-primary-500">0</p>
            <p className="text-sm text-gray-400 mt-1">LP Positions</p>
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
