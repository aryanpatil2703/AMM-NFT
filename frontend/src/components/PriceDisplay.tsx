import { useQuery } from '@tanstack/react-query';
import { tokenRegistry } from '../lib/tokenRegistry';

export function PriceDisplay({ pool }: { pool: any }) {
  const { data: decX } = useQuery({
    queryKey: ['token-decimals', pool.tokenX],
    queryFn: async () => (await tokenRegistry.getToken(pool.tokenX))?.decimals ?? 9,
    staleTime: Infinity,
  });

  const { data: decY } = useQuery({
    queryKey: ['token-decimals', pool.tokenY],
    queryFn: async () => (await tokenRegistry.getToken(pool.tokenY))?.decimals ?? 9,
    staleTime: Infinity,
  });

  if (decX === undefined || decY === undefined) return <span className="animate-pulse">...</span>;

  if (pool.reserveX === 0) return <span>0.0000</span>;

  const price = (pool.reserveY / pool.reserveX) * Math.pow(10, decX - decY);
  return <span>{price.toFixed(6)}</span>;
}
