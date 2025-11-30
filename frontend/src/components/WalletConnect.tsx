import { ConnectButton, useCurrentAccount } from '@mysten/dapp-kit';
import { shortenAddress } from '../lib/sui';

export function WalletConnect() {
  const account = useCurrentAccount();

  return (
    <div className="flex items-center gap-4">
      {account && (
        <div className="flex items-center gap-2 px-4 py-2 bg-gray-800 rounded-lg border border-gray-700">
          <div className="w-2 h-2 bg-green-500 rounded-full"></div>
          <span className="text-sm font-mono">{shortenAddress(account.address)}</span>
        </div>
      )}
      <ConnectButton className="btn-primary" />
    </div>
  );
}
