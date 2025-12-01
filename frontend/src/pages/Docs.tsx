import { Link } from 'react-router-dom';

export function Docs() {
  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-8">Documentation</h1>

      <div className="space-y-6">
        {/* Overview */}
        <div className="card">
          <h2 className="text-2xl font-bold mb-4">Welcome to Sui AMM</h2>
          <p className="text-gray-300 mb-4">
            A decentralized automated market maker (AMM) built on Sui Network with innovative LP position NFTs
            and comprehensive slippage protection.
          </p>
          <div className="flex gap-2">
            <Link to="/swap" className="btn-primary">
              Start Swapping
            </Link>
            <a
              href={`https://testnet.suivision.xyz/package/${import.meta.env.VITE_AMM_PACKAGE_ID}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary"
            >
              View Contract
            </a>
          </div>
        </div>

        {/* Features */}
        <div className="card">
          <h2 className="text-xl font-bold mb-4">Key Features</h2>
          <ul className="space-y-3 text-gray-300">
            <li className="flex gap-3">
              <span className="text-primary-500">✓</span>
              <div>
                <strong>Constant Product AMM (x·y=k)</strong>
                <p className="text-sm text-gray-400">Standard automated market maker formula with proven stability</p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="text-primary-500">✓</span>
              <div>
                <strong>LP Position NFTs</strong>
                <p className="text-sm text-gray-400">
                  Your liquidity positions are represented as transferable NFTs with dynamic metadata
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="text-primary-500">✓</span>
              <div>
                <strong>Triple Slippage Protection</strong>
                <p className="text-sm text-gray-400">Min output, deadline, and price limit checks on every swap</p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="text-primary-500">✓</span>
              <div>
                <strong>Multiple Fee Tiers</strong>
                <p className="text-sm text-gray-400">0.05%, 0.3%, and 1% fee options for different use cases</p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="text-primary-500">✓</span>
              <div>
                <strong>StableSwap Support</strong>
                <p className="text-sm text-gray-400">Capital-efficient swaps for stable pairs with low slippage</p>
              </div>
            </li>
          </ul>
        </div>

        {/* User Guides */}
        <div className="card">
          <h2 className="text-xl font-bold mb-4">User Guides</h2>
          <div className="space-y-4">
            <div>
              <h3 className="font-bold text-primary-400 mb-2">For Traders</h3>
              <ol className="list-decimal list-inside space-y-1 text-gray-300 text-sm">
                <li>Connect your Sui wallet</li>
                <li>Navigate to <Link to="/swap" className="text-primary-500 hover:underline">Swap</Link></li>
                <li>Select tokens and enter amount</li>
                <li>Set slippage tolerance (recommended: 0.5%)</li>
                <li>Review quote and execute swap</li>
              </ol>
            </div>

            <div>
              <h3 className="font-bold text-primary-400 mb-2">For Liquidity Providers</h3>
              <ol className="list-decimal list-inside space-y-1 text-gray-300 text-sm">
                <li>Browse <Link to="/pools" className="text-primary-500 hover:underline">Pools</Link> or create a new one</li>
                <li>Click "Add Liquidity" on desired pool</li>
                <li>Enter amounts (must match pool ratio)</li>
                <li>Receive LP Position NFT</li>
                <li>Track fees and IL in <Link to="/positions" className="text-primary-500 hover:underline">My Positions</Link></li>
                <li>Claim fees or auto-compound anytime</li>
              </ol>
            </div>

            <div>
              <h3 className="font-bold text-primary-400 mb-2">For Pool Creators</h3>
              <ol className="list-decimal list-inside space-y-1 text-gray-300 text-sm">
                <li>Go to <Link to="/create-pool" className="text-primary-500 hover:underline">Create Pool</Link></li>
                <li>Select token pair</li>
                <li>Choose fee tier (0.05%, 0.3%, or 1%)</li>
                <li>Optionally provide initial liquidity</li>
                <li>Earn creator fees from all swaps</li>
              </ol>
            </div>
          </div>
        </div>

        {/* Contract Info */}
        <div className="card">
          <h2 className="text-xl font-bold mb-4">Contract Information</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-400">Network:</span>
              <span className="font-mono">{import.meta.env.VITE_NETWORK}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Package ID:</span>
              <a
                href={`https://testnet.suivision.xyz/package/${import.meta.env.VITE_AMM_PACKAGE_ID}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-primary-500 hover:underline"
              >
                {import.meta.env.VITE_AMM_PACKAGE_ID?.slice(0, 20)}...
              </a>
            </div>
          </div>
        </div>

        {/* Safety */}
        <div className="card bg-yellow-900/20 border-yellow-500/50">
          <h2 className="text-xl font-bold mb-4 text-yellow-400">⚠️ Important Notes</h2>
          <ul className="space-y-2 text-sm text-gray-300">
            <li>• This is a testnet deployment - do not use real funds</li>
            <li>• Always review transaction details before signing</li>
            <li>• Liquidity provision carries risk of impermanent loss</li>
            <li>• Set appropriate slippage tolerance for your trade size</li>
            <li>• LP NFTs are transferable - handle them securely</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
