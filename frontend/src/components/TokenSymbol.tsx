import { useQuery } from '@tanstack/react-query';
import { tokenRegistry } from '../lib/tokenRegistry';
import { shortenAddress } from '../lib/sui';

interface TokenSymbolProps {
  type: string;
  className?: string;
}

export function TokenSymbol({ type, className = '' }: TokenSymbolProps) {
  const { data: token } = useQuery({
    queryKey: ['token-symbol', type],
    queryFn: async () => {
      return tokenRegistry.getToken(type);
    },
    staleTime: Infinity,
  });

  // If we have a symbol, use it. Otherwise, try to extract from type or shorten.
  const display = token?.symbol || extractSymbolFromType(type) || shortenAddress(type);

  return <span className={className}>{display}</span>;
}

function extractSymbolFromType(type: string): string | null {
  const match = type.match(/::([a-zA-Z0-9_]+)::[a-zA-Z0-9_]+$/);
  if (match) return match[1].toUpperCase();
  
  // Try to get the last part if it looks like a struct
  const parts = type.split('::');
  if (parts.length >= 3) {
    return parts[parts.length - 1];
  }
  return null;
}
