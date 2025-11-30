/**
 * Token Registry - Production-ready token management
 * Fetches and caches token metadata from on-chain sources
 */

import { SuiClient } from '@mysten/sui.js/client';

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
    // Check cache first
    if (this.cache.has(tokenType)) {
      return this.cache.get(tokenType)!;
    }

    if (!this.client) {
      throw new Error('TokenRegistry not initialized');
    }

    try {
      // For Sui native tokens, we can extract from the type string
      const typeMatch = tokenType.match(/0x[a-f0-9]+::([^:]+)::([^:]+)/i);
      if (typeMatch) {
        const [, , tokenName] = typeMatch;
        
        // Try to fetch coin metadata if available
        try {
          const metadata = await this.client.getCoinMetadata({ coinType: tokenType });
          if (metadata) {
            const token: Token = {
              address: tokenType,
              symbol: metadata.symbol,
              name: metadata.name,
              decimals: metadata.decimals,
              logoUrl: metadata.iconUrl || undefined,
              verified: true,
            };
            this.cache.set(tokenType, token);
            return token;
          }
        } catch (e) {
          // Metadata not available, create basic token info
        }

        // Fallback to basic info from type string
        const token: Token = {
          address: tokenType,
          symbol: tokenName.toUpperCase(),
          name: tokenName,
          decimals: 9, // Default decimals for Sui
          verified: false,
        };
        this.cache.set(tokenType, token);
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
    if (this.cache.has(tokenType)) {
      return this.cache.get(tokenType)!;
    }
    return this.fetchTokenMetadata(tokenType);
  }

  /**
   * Add custom token to registry
   */
  addToken(token: Token) {
    this.cache.set(token.address, token);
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
