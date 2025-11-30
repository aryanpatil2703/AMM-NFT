import { useQuery } from '@tanstack/react-query';
import { SuiClient } from '@mysten/sui.js/client';
import { useMemo } from 'react';
import { SUI_CONFIG } from '../config/constants';
import { poolCache } from '../lib/poolDiscovery';
import { tokenRegistry, type Token } from '../lib/tokenRegistry';

const suiClient = new SuiClient({ url: SUI_CONFIG.rpcUrl! });
tokenRegistry.initialize(suiClient);

/**
 * Fetches all pools, extracts unique tokens, and returns their metadata.
 */
export function useTokens() {
  const { data: pools, isLoading: isLoadingPools } = useQuery({
    queryKey: ['allPools'],
    queryFn: () => poolCache.getPools(suiClient),
    refetchInterval: 60000, // Refetch every minute
  });

  const { data: tokens, isLoading: isLoadingTokens } = useQuery({
    queryKey: ['allTokens', pools?.map(p => `${p.tokenX}-${p.tokenY}`).join(',')],
    queryFn: async () => {
      if (!pools) return [];

      const uniqueTokenTypes = new Set<string>();
      pools.forEach(pool => {
        uniqueTokenTypes.add(pool.tokenX);
        uniqueTokenTypes.add(pool.tokenY);
      });

      const tokenMetadataPromises = Array.from(uniqueTokenTypes).map(tokenType =>
        tokenRegistry.getToken(tokenType)
      );

      const tokenMetadata = await Promise.all(tokenMetadataPromises);
      
      // Filter out nulls and add SUI if not present
      const validTokens = tokenMetadata.filter((t): t is Token => t !== null);
      const suiAddress = '0x2::sui::SUI';
      if (!validTokens.some(t => t.address === suiAddress)) {
        const suiToken = await tokenRegistry.getToken(suiAddress);
        if (suiToken) {
          validTokens.unshift(suiToken);
        }
      }

      return validTokens;
    },
    enabled: !!pools && pools.length > 0,
  });
  
  const sortedTokens = useMemo(() => {
    return tokens?.sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [tokens]);

  return {
    tokens: sortedTokens ?? [],
    isLoading: isLoadingPools || isLoadingTokens,
  };
}
