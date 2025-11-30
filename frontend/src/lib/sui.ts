import { SuiClient } from '@mysten/sui.js/client';
import { SUI_CONFIG } from '../config/constants';

// Initialize Sui client
export const suiClient = new SuiClient({ url: SUI_CONFIG.rpcUrl });

// Helper to get full function name
export function getFullFunctionName(moduleName: string, functionName: string): string {
  return `${SUI_CONFIG.packageId}::${moduleName}::${functionName}`;
}

// Helper to format SUI amounts
export function formatSuiAmount(amount: string | number, decimals: number = 9): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  return (num / Math.pow(10, decimals)).toFixed(4);
}

// Helper to parse SUI amounts to smallest unit
export function parseSuiAmount(amount: string, decimals: number = 9): string {
  const num = parseFloat(amount);
  return Math.floor(num * Math.pow(10, decimals)).toString();
}

// Helper to shorten addresses
export function shortenAddress(address: string, chars: number = 4): string {
  if (!address) return '';
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
}

// Helper to calculate price impact
export function calculatePriceImpact(
  amountIn: number,
  reserveIn: number,
  reserveOut: number
): number {
  if (reserveIn === 0 || reserveOut === 0) return 0;
  
  const spotPrice = reserveOut / reserveIn;
  const amountOut = (amountIn * reserveOut) / (reserveIn + amountIn);
  const executionPrice = amountOut / amountIn;
  
  return ((spotPrice - executionPrice) / spotPrice) * 100;
}

// Helper to calculate expected output (constant product formula)
export function calculateExpectedOutput(
  amountIn: number,
  reserveIn: number,
  reserveOut: number,
  feeBps: number = 30
): number {
  if (reserveIn === 0 || reserveOut === 0) return 0;
  
  const amountInWithFee = amountIn * (10000 - feeBps);
  const numerator = amountInWithFee * reserveOut;
  const denominator = (reserveIn * 10000) + amountInWithFee;
  
  return numerator / denominator;
}

// Helper to calculate required Y amount for adding liquidity
export function calculateRequiredY(
  amountX: number,
  reserveX: number,
  reserveY: number
): number {
  if (reserveX === 0) return 0;
  return (amountX * reserveY) / reserveX;
}

// Helper to calculate LP tokens to mint
export function calculateLPTokens(
  amountX: number,
  amountY: number,
  reserveX: number,
  reserveY: number,
  totalSupply: number
): number {
  if (totalSupply === 0) {
    // First LP
    return Math.sqrt(amountX * amountY);
  }
  
  // Subsequent LPs
  return Math.min(
    (amountX * totalSupply) / reserveX,
    (amountY * totalSupply) / reserveY
  );
}

// Helper to format timestamp
export function formatTimestamp(timestamp: number): string {
  return new Date(timestamp).toLocaleString();
}

// Helper to calculate deadline in milliseconds
export function calculateDeadline(minutes: number): number {
  return Date.now() + minutes * 60 * 1000;
}

// ---- RPC helpers for events and positions ----

// Event type helpers
function fullType(moduleName: string, structName: string) {
  return `${SUI_CONFIG.packageId}::${moduleName}::${structName}`;
}

export type SwapEvent = {
  id: string;
  poolId: string;
  trader?: string;
  amountIn?: string;
  amountOut?: string;
  xIn?: string;
  yOut?: string;
  timestampMs?: number;
};

export async function fetchSwapEvents(poolId: string, limit: number = 20): Promise<SwapEvent[]> {
  // Try both AMM swap event names commonly used by this codebase
  const eventTypes = [
    fullType('LiquidityPool', 'SwapExecuted'),
    fullType('StableSwapPool', 'StableSwapExecuted'),
  ];

  const all: SwapEvent[] = [];
  for (const type of eventTypes) {
    const resp = await suiClient.queryEvents({
      query: { MoveEventType: type },
      limit,
      order: 'descending',
    });
    for (const e of resp.data) {
      const parsed: any = e.parsedJson || {};
      // Filter by pool when present
      if (parsed.pool && parsed.pool !== poolId) continue;
      all.push({
        id: e.id.txDigest,
        poolId: parsed.pool || poolId,
        trader: parsed.trader,
        amountIn: parsed.amount_in || parsed.x_in,
        amountOut: parsed.amount_out || parsed.y_out,
        xIn: parsed.x_in,
        yOut: parsed.y_out,
        timestampMs: e.timestampMs ? Number(e.timestampMs) : undefined,
      });
    }
  }
  // Sort by timestamp desc
  return all.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0)).slice(0, limit);
}

export type PositionNFT = {
  id: string;
  type: string;
  owner: string;
  poolId?: string;
  lpAmount?: string;
};

export async function fetchPositions(ownerAddress: string): Promise<PositionNFT[]> {
  const nftType = fullType('LPPositionNFT', 'LPPositionNFT');
  const resp = await suiClient.getOwnedObjects({
    owner: ownerAddress,
    filter: { StructType: nftType },
    options: { showType: true, showOwner: true, showContent: true },
  });
  const positions: PositionNFT[] = [];
  for (const o of resp.data) {
    const id = o.data?.objectId || o.data?.objectId || '';
    const type = o.data?.type || nftType;
    const owner = typeof o.data?.owner === 'object' ? (o.data?.owner as any).AddressOwner : '';
    let poolId: string | undefined;
    let lpAmount: string | undefined;
    const content = (o.data as any)?.content;
    if (content && content.dataType === 'moveObject') {
      const fields = content.fields || {};
      poolId = fields.pool?.id;
      lpAmount = fields.lp_amount || fields.amount;
    }
    positions.push({ id, type, owner, poolId, lpAmount });
  }
  return positions;
}

export type PositionMetadata = {
  currentX: string;
  currentY: string;
  recordedAccruedX: string;
  recordedAccruedY: string;
  poolUnclaimedX: string;
  poolUnclaimedY: string;
  impermanentLossBps: string;
  initialDepositX: string;
  initialDepositY: string;
};

export async function fetchPositionMetadata(
  positionId: string,
  poolId: string
): Promise<PositionMetadata | null> {
  try {
    // Note: devInspectTransactionBlock requires proper BCS decoding of return values
    // For now, return null and rely on object fields; full implementation needs BCS parser
    console.warn('fetchPositionMetadata: BCS decoding not yet implemented', { positionId, poolId });
    return null;
  } catch (e) {
    console.error('fetchPositionMetadata error:', e);
    return null;
  }
}
