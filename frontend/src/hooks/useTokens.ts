import { useQuery } from '@tanstack/react-query';
import { SuiClient } from '@mysten/sui.js/client';
import { useMemo } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { SUI_CONFIG, DEMO_TOKENS } from '../config/constants';
import { poolCache } from '../lib/poolDiscovery';
import { tokenRegistry, type Token } from '../lib/tokenRegistry';
import { normalizeSuiType } from '../lib/sui';

const suiClient = new SuiClient({ url: SUI_CONFIG.rpcUrl! });
tokenRegistry.initialize(suiClient);

/**
 * Fetches all pools, extracts unique tokens, and returns their metadata.
 */
export function useTokens() {
  const account = useCurrentAccount();
  const { data: pools, isLoading: isLoadingPools } = useQuery({
    queryKey: ['allPools'],
    queryFn: () => poolCache.getPools(suiClient),
    refetchInterval: 60000, // Refetch every minute
  });

  const { data: tokens, isLoading: isLoadingTokens } = useQuery({
    queryKey: ['allTokens', pools?.map(p => `${p.tokenX}-${p.tokenY}`).join(','), account?.address],
    queryFn: async () => {
      const validTokens: Token[] = [];
      const uniqueAddresses = new Set<string>();

      // Helper to add token if unique
      const addToken = (t: Token) => {
        const norm = normalizeSuiType(t.address);
        if (!uniqueAddresses.has(norm)) {
          uniqueAddresses.add(norm);
          validTokens.push(t);
        }
      };

      // 1. Always ensure native SUI token is available
      const suiAddress = '0x2::sui::SUI';
      const suiToken = await tokenRegistry.getToken(suiAddress);
      if (suiToken) addToken(suiToken);

      // 2. Add DEMO_TOKENS from constants
      for (const dt of DEMO_TOKENS) {
        // Check if we already have this token (normalized check is done in addToken, but we need to fetch if missing)
        const normDt = normalizeSuiType(dt.address);
        if (!uniqueAddresses.has(normDt)) {
          const t = await tokenRegistry.getToken(dt.address);
          if (t) addToken(t);
        }
      }

      // 3. Scan User Wallet for Tokens
      if (account?.address) {
        try {
          const balances = await suiClient.getAllBalances({ owner: account.address });
          for (const bal of balances) {
            if (Number(bal.totalBalance) > 0) {
              const t = await tokenRegistry.getToken(bal.coinType);
              if (t) addToken(t);
            }
          }
        } catch (e) {
          console.warn('Failed to fetch user balances:', e);
        }
      }

      // 4. If pools exist, add their token types
      if (pools && pools.length > 0) {
        const poolTokens = new Set<string>();
        pools.forEach(pool => {
          poolTokens.add(pool.tokenX);
          poolTokens.add(pool.tokenY);
        });

        const tokenMetadata = await Promise.all(
          Array.from(poolTokens).map(tokenType => tokenRegistry.getToken(tokenType))
        );

        for (const t of tokenMetadata) {
          if (t) addToken(t);
        }
      }

      return validTokens;
    },
    // Always enabled so that SUI at least is available
  });

  const sortedTokens = useMemo(() => {
    return tokens?.sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [tokens]);

  return {
    tokens: sortedTokens ?? [],
    isLoading: isLoadingPools || isLoadingTokens,
  };
}
