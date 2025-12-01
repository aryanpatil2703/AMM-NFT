import { useQuery } from '@tanstack/react-query';
import { tokenRegistry } from '../lib/tokenRegistry';
import { formatSuiAmount } from '../lib/sui';

interface TokenAmountProps {
  amount: string | number;
  tokenType: string;
  fixed?: number;
  prefix?: string;
  suffix?: string;
}

export function TokenAmount({ amount, tokenType, fixed = 4, prefix = '', suffix = '' }: TokenAmountProps) {
  const { data: decimals } = useQuery({
    queryKey: ['token-decimals', tokenType],
    queryFn: async () => {
      const meta = await tokenRegistry.getToken(tokenType);
      return meta?.decimals ?? 9;
    },
    staleTime: Infinity,
  });

  if (decimals === undefined) {
    return <span className="animate-pulse">...</span>;
  }

  const formatted = formatSuiAmount(amount, decimals, fixed);

  return (
    <span>
      {prefix}{formatted}{suffix}
    </span>
  );
}
