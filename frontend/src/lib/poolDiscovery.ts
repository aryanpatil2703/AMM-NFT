/**
 * Pool Discovery and Management
 * Dynamically discovers and manages liquidity pools
 */

import { SuiClient } from '@mysten/sui.js/client';
import { SUI_CONFIG } from '../config/constants';
import { normalizeSuiType, normalizeSuiAddress, extractAddressFromType } from './sui';

export interface PoolInfo {
  objectId: string;
  tokenX: string;
  tokenY: string;
  reserveX: string;
  reserveY: string;
  lpSupply: string;
  feeTier: number;
  isStable: boolean;
  amplificationCoefficient?: string;
}

/**
 * Fetch all pools from the factory
 */
export async function discoverPools(client: SuiClient): Promise<PoolInfo[]> {
  try {
    // Get factory object
    const factoryObj = await client.getObject({
      id: SUI_CONFIG.factoryId!,
      options: { showContent: true },
    });

    if (!factoryObj.data?.content || !('fields' in factoryObj.data.content)) {
      console.error('Factory object not found or invalid');
      return [];
    }

    const fields = factoryObj.data.content.fields as any;

    // Extract pool IDs from factory
    // The structure depends on how pools are stored in the factory
    // Common patterns:
    // 1. Table/Bag of pools
    // 2. Vector of pool IDs
    // 3. Dynamic fields

    const poolIds: string[] = [];

    // If pools are stored in a table/bag
    try {
      if (fields.pools && !Array.isArray(fields.pools)) {
        const rawParent = fields.pools?.fields?.id?.id ?? fields.pools;
        const parentId = typeof rawParent === 'string' ? rawParent : undefined;

        if (parentId) {
          const dynamicFields = await client.getDynamicFields({ parentId });
          poolIds.push(...dynamicFields.data.map((df) => df.objectId));
        }
      }
    } catch (e) {
      console.warn('Failed to read dynamic fields for pools; continuing with other sources', e);
    }

    // If pools is a vector of PoolInfo structs (current implementation)
    if (fields.pools && Array.isArray(fields.pools)) {
      fields.pools.forEach((info: any) => {
        // Handle both direct fields access and nested fields (Sui RPC variation)
        const poolAddr = info.fields?.pool_addr || info.pool_addr;
        if (poolAddr) {
          poolIds.push(poolAddr);
        }
      });
    }

    // If pools are in a vector of IDs (legacy/alternative)
    if (fields.pool_ids && Array.isArray(fields.pool_ids)) {
      poolIds.push(...fields.pool_ids);
    }

    // Fetch all pool objects in parallel
    const poolObjects = await Promise.all(
      poolIds.map(id =>
        client.getObject({
          id,
          options: { showContent: true, showType: true },
        })
      )
    );

    // Parse pool data
    const pools: PoolInfo[] = [];
    for (const obj of poolObjects) {
      if (!obj.data?.content || !('fields' in obj.data.content)) continue;

      const fields = obj.data.content.fields as any;
      const type = obj.data.type || '';

      const pool: PoolInfo = {
        objectId: obj.data.objectId,
        tokenX: extractTokenType(type, 0) || fields.token_x_type || fields.token_x || 'Unknown',
        tokenY: extractTokenType(type, 1) || fields.token_y_type || fields.token_y || 'Unknown',
        reserveX: fields.reserve_x?.toString() || (typeof fields.balance_x === 'object' ? fields.balance_x?.fields?.value : fields.balance_x)?.toString() || '0',
        reserveY: fields.reserve_y?.toString() || (typeof fields.balance_y === 'object' ? fields.balance_y?.fields?.value : fields.balance_y)?.toString() || '0',
        lpSupply: fields.lp_supply?.toString() || fields.total_lp?.toString() || '0',
        feeTier: parseInt(fields.fee_tier || fields.fee_bps || '30'),
        isStable: type.includes('StableSwapPool'),
        amplificationCoefficient: fields.amplification_coefficient?.toString(),
      };

      pools.push(pool);
    }

    return pools;
  } catch (error) {
    console.error('Failed to discover pools:', error);
    return [];
  }
}

/**
 * Find pools for a specific token pair
 */
export async function findPoolsForPair(
  client: SuiClient,
  tokenX: string,
  tokenY: string
): Promise<PoolInfo[]> {
  const allPools = await discoverPools(client);

  // Normalize input types for comparison
  const typeX = normalizeSuiType(tokenX);
  const typeY = normalizeSuiType(tokenY);

  return allPools.filter(pool => {
    // Normalize pool token types
    const poolX = normalizeSuiType(pool.tokenX);
    const poolY = normalizeSuiType(pool.tokenY);

    const matchForward = poolX === typeX && poolY === typeY;
    const matchReverse = poolX === typeY && poolY === typeX;
    return matchForward || matchReverse;
  });
}

/**
 * Find the best pool for a swap (highest liquidity, lowest fee)
 */
export function selectBestPool(pools: PoolInfo[]): PoolInfo | null {
  if (pools.length === 0) return null;

  // Sort by liquidity (reserveX * reserveY) descending
  const sorted = [...pools].sort((a, b) => {
    const liquidityA = BigInt(a.reserveX) * BigInt(a.reserveY);
    const liquidityB = BigInt(b.reserveX) * BigInt(b.reserveY);
    return liquidityB > liquidityA ? 1 : -1;
  });

  return sorted[0];
}

/**
 * Extract token type from pool type string
 * Example: 0xPACKAGE::LiquidityPool::Pool<0xTOKEN_X, 0xTOKEN_Y>
 */
function extractTokenType(typeString: string, index: 0 | 1): string | null {
  const match = typeString.match(/<([^,>]+),\s*([^>]+)>/);
  if (!match) return null;

  return index === 0 ? match[1].trim() : match[2].trim();
}

/**
 * Cache for discovered pools
 */
class PoolCache {
  private cache: Map<string, { pools: PoolInfo[]; timestamp: number }> = new Map();
  private ttl = 60000; // 1 minute cache

  async getPools(client: SuiClient, forceRefresh = false): Promise<PoolInfo[]> {
    const key = 'all_pools';
    const cached = this.cache.get(key);

    if (!forceRefresh && cached && Date.now() - cached.timestamp < this.ttl) {
      return cached.pools;
    }

    const pools = await discoverPools(client);
    this.cache.set(key, { pools, timestamp: Date.now() });
    return pools;
  }

  invalidate() {
    this.cache.clear();
  }
}

export const poolCache = new PoolCache();
