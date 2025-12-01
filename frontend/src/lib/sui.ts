import { SuiClient } from '@mysten/sui.js/client';
import { SUI_CONFIG } from '../config/constants';

// Initialize Sui client
export const suiClient = new SuiClient({ url: SUI_CONFIG.rpcUrl });

// Helper to get full function name
export function getFullFunctionName(moduleName: string, functionName: string): string {
  return `${SUI_CONFIG.packageId}::${moduleName}::${functionName}`;
}

// Helper to extract address from a type string (e.g. "0x2::sui::SUI" -> "0x2")
export function extractAddressFromType(type: string): string {
  if (!type) return '';
  if (type.includes('::')) {
    return type.split('::')[0];
  }
  return type;
}

// Helper to normalize SUI address to 64 chars (0x + 64 hex)
export function normalizeSuiAddress(address: string): string {
  if (!address) return '';
  let addr = address;
  if (addr.startsWith('0x')) {
    addr = addr.slice(2);
  }
  return '0x' + addr.padStart(64, '0');
}

// Helper to normalize SUI struct tag (e.g. 0x2::sui::SUI -> 0x00...02::sui::SUI)
export function normalizeSuiType(type: string): string {
  if (!type) return '';
  const parts = type.split('::');
  if (parts.length >= 1) {
    parts[0] = normalizeSuiAddress(parts[0]);
  }
  return parts.join('::');
}

// -------------------------
// Amount helpers
// -------------------------

// Helper to format SUI/token amounts for display
export function formatSuiAmount(amount: string | number | bigint, decimals: number = 9): string {
  const big = typeof amount === 'bigint' ? amount : BigInt(Math.floor(Number(amount)));
  const base = BigInt(10) ** BigInt(decimals);
  const whole = big / base;
  const fraction = big % base;
  const fractionStr = fraction.toString().padStart(decimals, '0').slice(0, 4);
  return `${whole.toString()}.${fractionStr}`;
}

// Helper to parse user input (decimal string) to raw u128-compatible string
export function parseSuiAmount(amount: string, decimals: number = 9): string {
  const trimmed = amount.trim();
  if (!trimmed) return '0';
  const [wholePart, fracPartRaw] = trimmed.split('.');
  const fracPart = (fracPartRaw || '').padEnd(decimals, '0').slice(0, decimals);
  const whole = BigInt(wholePart || '0');
  const frac = BigInt(fracPart || '0');
  const base = BigInt(10) ** BigInt(decimals);
  const total = whole * base + frac;
  return total.toString();
}

// Helper to shorten addresses
export function shortenAddress(address: string, chars: number = 4): string {
  if (!address) return '';
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
}

// Helper to calculate price impact (percentage) using CPMM formula
export function calculatePriceImpact(
  amountIn: number,
  reserveIn: number,
  reserveOut: number
): number {
  if (reserveIn === 0 || reserveOut === 0 || amountIn <= 0) return 0;

  const spotPrice = reserveOut / reserveIn;
  const amountOut = (amountIn * reserveOut) / (reserveIn + amountIn);
  const executionPrice = amountOut / amountIn;

  if (spotPrice === 0) return 0;
  return ((spotPrice - executionPrice) / spotPrice) * 100;
}

// BigInt-based AMM quote result for constant product pools
export type AmmQuote = {
  idealOut: bigint; // output without fees
  expectedOut: bigint; // output after LP/protocol/creator fees
  priceImpactBps: bigint; // price impact in basis points
  totalFeeIn: bigint; // total fee taken in token_in units
  lpFeeIn: bigint;
  protocolFeeIn: bigint;
  creatorFeeIn: bigint;
};

// Core CPMM BigInt math matching Move-side behavior (approximate)
export function getAmmQuote(
  amountInRaw: bigint,
  reserveInRaw: bigint,
  reserveOutRaw: bigint,
  feeBps: bigint = BigInt(30),
  protocolFeeShareBps: bigint = BigInt(2000), // example: 20% of fee to protocol
  creatorFeeBps: bigint = BigInt(200) // example: 2% of protocol share to creator
): AmmQuote {
  if (reserveInRaw === BigInt(0) || reserveOutRaw === BigInt(0) || amountInRaw === BigInt(0)) {
    return {
      idealOut: BigInt(0),
      expectedOut: BigInt(0),
      priceImpactBps: BigInt(0),
      totalFeeIn: BigInt(0),
      lpFeeIn: BigInt(0),
      protocolFeeIn: BigInt(0),
      creatorFeeIn: BigInt(0),
    };
  }

  const BPS = BigInt(10_000);

  // Ideal output (no fee): amount_out = amount_in * reserve_out / (reserve_in + amount_in)
  const idealNum = amountInRaw * reserveOutRaw;
  const idealDen = reserveInRaw + amountInRaw;
  const idealOut = idealNum / idealDen;

  // Fee-adjusted input
  const amountInWithFee = (amountInRaw * (BPS - feeBps)) / BPS;
  const num = amountInWithFee * reserveOutRaw;
  const den = reserveInRaw + amountInWithFee;
  const expectedOut = num / den;

  const totalFeeIn = amountInRaw - amountInWithFee;
  const protocolFeeIn = (totalFeeIn * protocolFeeShareBps) / BPS;
  const creatorFeeIn = (protocolFeeIn * creatorFeeBps) / BPS;
  const lpFeeIn = totalFeeIn - protocolFeeIn;

  // Price impact in bps: (ideal_out - expected_out) / ideal_out * 10_000
  let priceImpactBps = BigInt(0);
  if (idealOut > BigInt(0)) {
    const diff = idealOut - expectedOut;
    priceImpactBps = (diff * BPS) / idealOut;
  }

  return {
    idealOut,
    expectedOut,
    priceImpactBps,
    totalFeeIn,
    lpFeeIn,
    protocolFeeIn,
    creatorFeeIn,
  };
}

// Legacy helper to calculate expected output (kept for compatibility with existing tests)
export function calculateExpectedOutput(
  amountIn: number,
  reserveIn: number,
  reserveOut: number,
  feeBps: number = 30
): number {
  if (reserveIn === 0 || reserveOut === 0) return 0;

  const quote = getAmmQuote(
    BigInt(Math.floor(amountIn)),
    BigInt(Math.floor(reserveIn)),
    BigInt(Math.floor(reserveOut)),
    BigInt(feeBps)
  );

  return Number(quote.expectedOut);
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

// Helper to select coins with enough balance
export async function selectCoinsWithBalance(
  client: SuiClient,
  owner: string,
  coinType: string,
  requiredAmount: bigint
): Promise<string[]> {
  let cursor: string | null | undefined = null;
  let currentBalance = BigInt(0);
  const selectedCoins: string[] = [];

  do {
    const coins = await client.getCoins({
      owner,
      coinType,
      cursor,
      limit: 50,
    });

    for (const coin of coins.data) {
      selectedCoins.push(coin.coinObjectId);
      currentBalance += BigInt(coin.balance);
      if (currentBalance >= requiredAmount) {
        return selectedCoins;
      }
    }

    cursor = coins.nextCursor;
  } while (cursor);

  throw new Error(`Insufficient balance. Required: ${requiredAmount}, Available: ${currentBalance}`);
}
