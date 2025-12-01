import { useQuery } from '@tanstack/react-query';
import { SuiClient } from '@mysten/sui.js/client';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { SUI_CONFIG } from '../config/constants';

export function useBalance(coinType: string | null | undefined) {
  const account = useCurrentAccount();
  const client = new SuiClient({ url: SUI_CONFIG.rpcUrl });

  const { data, isLoading, error } = useQuery({
    queryKey: ['balance', account?.address, coinType],
    queryFn: async () => {
      if (!account || !coinType) return 0;
      const res = await client.getBalance({ owner: account.address, coinType });
      const total = BigInt(res.totalBalance || '0');
      return Number(total);
    },
    enabled: !!account && !!coinType,
    staleTime: 10_000,
  });

  return {
    rawBalance: data ?? 0,
    isLoading,
    error,
  };
}
