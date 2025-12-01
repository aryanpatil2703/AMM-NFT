import { useState } from 'react';
import { Toast } from '../components/Toast';

type ToastInfo = {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
  txDigest?: string;
  network?: string;
};

let toastId = 0;

export function useToasts() {
  const [toasts, setToasts] = useState<ToastInfo[]>([]);

  const addToast = (
    message: string,
    type: 'success' | 'error' | 'info',
    txDigest?: string,
    network?: string
  ) => {
    const id = toastId++;
    setToasts((prev) => [...prev, { id, message, type, txDigest, network }]);
  };

  const removeToast = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const ToastContainer = () => (
    <div className="fixed top-5 right-5 z-50 space-y-2">
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          txDigest={toast.txDigest}
          network={toast.network}
          onClose={() => removeToast(toast.id)}
        />
      ))}
    </div>
  );

  return { addToast, ToastContainer };
}
