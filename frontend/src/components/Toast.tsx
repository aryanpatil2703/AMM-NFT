import { XMarkIcon, CheckCircleIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { useEffect, useState } from 'react';

type ToastType = 'success' | 'error' | 'info';

interface ToastProps {
  message: string;
  type: ToastType;
  onClose: () => void;
  duration?: number;
  txDigest?: string;
  network?: string;
}

const icons = {
  success: <CheckCircleIcon className="h-6 w-6 text-green-400" />,
  error: <ExclamationTriangleIcon className="h-6 w-6 text-red-400" />,
  info: <ExclamationTriangleIcon className="h-6 w-6 text-blue-400" />,
};

const explorerUrl = (network: string, digest: string) => {
    if (network === 'mainnet') {
        return `https://suiscan.xyz/mainnet/tx/${digest}`;
    }
    return `https://suiscan.xyz/testnet/tx/${digest}`;
}

export function Toast({ message, type, onClose, duration = 5000, txDigest, network = 'testnet' }: ToastProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(true);
    const timer = setTimeout(() => {
      setVisible(false);
      setTimeout(onClose, 300); // Allow for fade-out transition
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  return (
    <div
      className={`fixed top-5 right-5 w-full max-w-sm p-4 rounded-lg shadow-lg bg-gray-800 border border-gray-700 transition-opacity duration-300 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div className="flex items-start">
        <div className="flex-shrink-0">{icons[type]}</div>
        <div className="ml-3 w-0 flex-1 pt-0.5">
          <p className="text-sm font-medium text-white">{message}</p>
          {txDigest && (
            <p className="mt-1 text-sm text-gray-400">
              <a
                href={explorerUrl(network, txDigest)}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-primary-400"
              >
                View on Explorer
              </a>
            </p>
          )}
        </div>
        <div className="ml-4 flex-shrink-0 flex">
          <button onClick={onClose} className="inline-flex text-gray-400 hover:text-white">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
