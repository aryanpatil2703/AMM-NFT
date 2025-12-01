import { useState, useEffect } from 'react';
import { SUI_CONFIG, SLIPPAGE_OPTIONS } from '../config/constants';

export function Settings() {
  const [slippage, setSlippage] = useState<number>(0.005);
  const [customSlippage, setCustomSlippage] = useState<string>('');
  const [rpcUrl, setRpcUrl] = useState<string>(SUI_CONFIG.rpcUrl);
  const [explorer, setExplorer] = useState<string>('suiscan');

  useEffect(() => {
    const storedSlippage = localStorage.getItem('amm_slippage');
    if (storedSlippage) {
      setSlippage(Number(storedSlippage));
    }
    
    const storedRpc = localStorage.getItem('amm_rpc_url');
    if (storedRpc) {
      setRpcUrl(storedRpc);
    }

    const storedExplorer = localStorage.getItem('amm_explorer');
    if (storedExplorer) {
      setExplorer(storedExplorer);
    }
  }, []);

  const handleSlippageChange = (value: number) => {
    setSlippage(value);
    setCustomSlippage('');
    localStorage.setItem('amm_slippage', value.toString());
  };

  const handleCustomSlippageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setCustomSlippage(val);
    const num = parseFloat(val);
    if (!isNaN(num)) {
      setSlippage(num / 100);
      localStorage.setItem('amm_slippage', (num / 100).toString());
    }
  };

  const handleRpcChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRpcUrl(e.target.value);
    localStorage.setItem('amm_rpc_url', e.target.value);
  };

  const handleExplorerChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setExplorer(e.target.value);
    localStorage.setItem('amm_explorer', e.target.value);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-3xl font-bold mb-8">Settings</h1>

      <div className="card space-y-8">
        {/* Slippage Settings */}
        <section>
          <h2 className="text-xl font-bold mb-4">Slippage Tolerance</h2>
          <div className="flex flex-wrap gap-3 mb-4">
            {SLIPPAGE_OPTIONS.filter(o => o.value > 0).map((option) => (
              <button
                key={option.value}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  slippage === option.value && !customSlippage
                    ? 'bg-primary-500 text-white'
                    : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
                }`}
                onClick={() => handleSlippageChange(option.value)}
              >
                {option.label}
              </button>
            ))}
            <div className="relative flex items-center">
              <input
                type="number"
                placeholder="Custom"
                className={`input w-24 pr-6 ${customSlippage ? 'border-primary-500' : ''}`}
                value={customSlippage}
                onChange={handleCustomSlippageChange}
              />
              <span className="absolute right-3 text-gray-400">%</span>
            </div>
          </div>
          <p className="text-sm text-gray-400">
            Your transaction will revert if the price changes unfavorably by more than this percentage.
          </p>
        </section>

        <div className="border-t border-gray-700" />

        {/* Network Settings */}
        <section>
          <h2 className="text-xl font-bold mb-4">Network & RPC</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                RPC Node URL
              </label>
              <input
                type="text"
                className="input w-full font-mono text-sm"
                value={rpcUrl}
                onChange={handleRpcChange}
                placeholder="https://fullnode.testnet.sui.io:443"
              />
              <p className="text-xs text-gray-500 mt-1">
                Current network: <span className="text-green-400 font-bold">Testnet</span>
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Preferred Explorer
              </label>
              <select
                className="input w-full"
                value={explorer}
                onChange={handleExplorerChange}
              >
                <option value="suiscan">Suiscan</option>
                <option value="suivision">SuiVision</option>
                <option value="polymedia">Polymedia</option>
              </select>
            </div>
          </div>
        </section>

        <div className="border-t border-gray-700" />

        {/* Interface Settings */}
        <section>
          <h2 className="text-xl font-bold mb-4">Interface</h2>
          <div className="flex items-center justify-between">
            <span className="text-gray-300">Theme</span>
            <div className="flex bg-gray-700 rounded-lg p-1">
              <button className="px-3 py-1 rounded bg-gray-600 text-white text-sm font-medium">Dark</button>
              <button className="px-3 py-1 rounded text-gray-400 text-sm font-medium hover:text-white" disabled>Light</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
