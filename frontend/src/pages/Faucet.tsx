import { useCurrentAccount } from '@mysten/dapp-kit';
import { useState } from 'react';
import { TokenIcon } from '../components/TokenIcon';

export function Faucet() {
  const account = useCurrentAccount();
  const [minting, setMinting] = useState<string | null>(null);

  const handleMint = (symbol: string) => {
    setMinting(symbol);
    // Simulate minting delay
    setTimeout(() => {
      alert(`Minted 1000 ${symbol} (Mock)`);
      setMinting(null);
    }, 1500);
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold mb-4 bg-gradient-to-r from-primary-400 to-primary-600 bg-clip-text text-transparent">
          Testnet Faucet
        </h1>
        <p className="text-xl text-gray-400">
          Get test tokens to experiment with the AMM
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        {/* SUI Faucet */}
        <div className="card border-primary-500/30">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center text-2xl">
              💧
            </div>
            <div>
              <h2 className="text-2xl font-bold">SUI Gas</h2>
              <p className="text-gray-400">Required for transaction fees</p>
            </div>
          </div>
          
          <div className="space-y-4">
            <p className="text-sm text-gray-300">
              To get SUI on testnet, you can use the official Sui Discord faucet or the wallet faucet.
            </p>
            <div className="bg-gray-800 p-4 rounded-lg font-mono text-sm">
              !faucet {account?.address || '<your-address>'}
            </div>
            <a 
              href="https://discord.gg/sui" 
              target="_blank" 
              rel="noreferrer"
              className="btn-primary w-full block text-center"
            >
              Join Sui Discord
            </a>
          </div>
        </div>

        {/* Token Faucet */}
        <div className="card">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 rounded-full bg-purple-500/20 flex items-center justify-center text-2xl">
              🪙
            </div>
            <div>
              <h2 className="text-2xl font-bold">Mock Tokens</h2>
              <p className="text-gray-400">Mint test assets for swapping</p>
            </div>
          </div>

          <div className="space-y-4">
            {[
              { symbol: 'BTC', name: 'Bitcoin', color: '#F7931A' },
              { symbol: 'ETH', name: 'Ethereum', color: '#627EEA' },
              { symbol: 'USDC', name: 'USD Coin', color: '#2775CA' },
            ].map((token) => (
              <div key={token.symbol} className="flex items-center justify-between p-3 bg-gray-700/50 rounded-lg hover:bg-gray-700 transition-colors">
                <div className="flex items-center gap-3">
                  <TokenIcon symbol={token.symbol} className="w-8 h-8" />
                  <div>
                    <div className="font-bold">{token.symbol}</div>
                    <div className="text-xs text-gray-400">{token.name}</div>
                  </div>
                </div>
                <button 
                  className="btn-secondary text-sm py-1 px-3"
                  onClick={() => handleMint(token.symbol)}
                  disabled={!!minting}
                >
                  {minting === token.symbol ? 'Minting...' : 'Mint 1000'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-8 p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg text-yellow-200 text-sm text-center">
        Note: These are testnet tokens with no real value. They are used solely for testing the AMM functionality.
      </div>
    </div>
  );
}
