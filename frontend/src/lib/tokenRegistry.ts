/**
 * Token Registry - Production-ready token management
 * Fetches and caches token metadata from on-chain sources
 */

import { SuiClient } from '@mysten/sui.js/client';
import { normalizeSuiType } from './sui';

export interface Token {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoUrl?: string;
  totalSupply?: string;
  verified?: boolean;
}

class TokenRegistry {
  private cache: Map<string, Token> = new Map();
  private client: SuiClient | null = null;

  initialize(client: SuiClient) {
    this.client = client;
  }

  /**
   * Fetch token metadata from chain
   */
  async fetchTokenMetadata(tokenType: string): Promise<Token | null> {
    const normalizedType = normalizeSuiType(tokenType);

    // Check cache first
    if (this.cache.has(normalizedType)) {
      return this.cache.get(normalizedType)!;
    }

    if (!this.client) {
      throw new Error('TokenRegistry not initialized');
    }

    try {
      // For Sui native tokens, we can extract from the type string
      const typeMatch = normalizedType.match(/0x[a-f0-9]+::([^:]+)::([^:]+)/i);
      if (typeMatch) {
        const [, , tokenName] = typeMatch;

        // Try to fetch coin metadata if available
        try {
          const metadata = await this.client.getCoinMetadata({ coinType: normalizedType });
          if (metadata) {
            const token: Token = {
              address: normalizedType,
              symbol: metadata.symbol,
              name: metadata.name,
              decimals: metadata.decimals,
              logoUrl: metadata.iconUrl || undefined,
              verified: true,
            };
            this.cache.set(normalizedType, token);
            return token;
          }
        } catch (e) {
          // Metadata not available, create basic token info
        }

        // Fallback to basic info from type string
        const token: Token = {
          address: normalizedType,
          symbol: tokenName.toUpperCase(),
          name: tokenName,
          decimals: 9, // Default decimals for Sui
          verified: false,
        };
        this.cache.set(normalizedType, token);
        return token;
      }

      return null;
    } catch (error) {
      console.error('Failed to fetch token metadata:', error);
      return null;
    }
  }

  /**
   * Get token from cache or fetch if not available
   */
  async getToken(tokenType: string): Promise<Token | null> {
    const normalizedType = normalizeSuiType(tokenType);
    if (this.cache.has(normalizedType)) {
      return this.cache.get(normalizedType)!;
    }
    return this.fetchTokenMetadata(normalizedType);
  }

  /**
   * Add custom token to registry
   */
  addToken(token: Token) {
    const normalizedType = normalizeSuiType(token.address);
    this.cache.set(normalizedType, { ...token, address: normalizedType });
  }

  /**
   * Get all cached tokens
   */
  getAllTokens(): Token[] {
    return Array.from(this.cache.values());
  }

  /**
   * Clear cache
   */
  clearCache() {
    this.cache.clear();
  }
}

export const tokenRegistry = new TokenRegistry();
