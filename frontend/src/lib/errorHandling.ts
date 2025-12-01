/**
 * Error handling utilities for production
 */

export class AMMError extends Error {
  code: string;
  details?: any;
  constructor(message: string, code: string, details?: any) {
    super(message);
    this.name = 'AMMError';
    this.code = code;
    this.details = details;
  }
}

/**
 * Parse Sui transaction error
 */
export function parseTransactionError(error: any): string {
  if (!error) return 'Unknown error occurred';

  // Handle string errors
  if (typeof error === 'string') {
    return error;
  }

  // Handle error objects
  if (error.message) {
    const msg = error.message.toLowerCase();
    
    // Common error patterns
    if (msg.includes('insufficient gas') || msg.includes('gas')) {
      return 'Insufficient SUI for gas fees';
    }
    
    if (msg.includes('insufficient balance') || msg.includes('balance')) {
      return 'Insufficient token balance';
    }
    
    if (
      msg.includes('e_insufficient_output') ||
      msg.includes('insufficient output') ||
      msg.includes('slippage') ||
      msg.includes('min_out')
    ) {
      return 'Transaction would exceed slippage tolerance. Try increasing slippage or using a smaller trade size.';
    }
    
    if (msg.includes('e_invalid_price_limit') || msg.includes('invalid price limit')) {
      return 'Swap price exceeded your limit. Relax the price limit or reduce trade size.';
    }

    if (msg.includes('e_deadline_exceeded') || msg.includes('deadline')) {
      return 'Transaction deadline exceeded. Please increase the deadline and try again.';
    }
    
    if (msg.includes('pool not found') || msg.includes('pool does not exist')) {
      return 'Pool not found. It may have been removed.';
    }
    
    if (msg.includes('rejected') || msg.includes('user rejected')) {
      return 'Transaction rejected by user';
    }
    
    if (msg.includes('network') || msg.includes('connection')) {
      return 'Network error. Please check your connection and try again.';
    }
    
    if (msg.includes('not enough liquidity')) {
      return 'Insufficient liquidity in pool for this trade';
    }

    return error.message;
  }

  // Handle error codes
  if (error.code) {
    switch (error.code) {
      case 'INSUFFICIENT_BALANCE':
        return 'Insufficient token balance';
      case 'INSUFFICIENT_LIQUIDITY':
        return 'Insufficient liquidity in pool';
      case 'SLIPPAGE_EXCEEDED':
        return 'Price moved too much. Increase slippage tolerance.';
      case 'DEADLINE_EXCEEDED':
        return 'Transaction took too long. Please try again.';
      case 'INVALID_AMOUNT':
        return 'Invalid amount provided';
      case 'POOL_NOT_FOUND':
        return 'Pool not found';
      case 'WALLET_NOT_CONNECTED':
        return 'Please connect your wallet';
      default:
        return `Error: ${error.code}`;
    }
  }

  return 'An unexpected error occurred. Please try again.';
}

/**
 * Log error to monitoring service (implement with your monitoring solution)
 */
export function logError(error: Error | AMMError, context?: any) {
  console.error('[AMM Error]', {
    message: error.message,
    name: error.name,
    stack: error.stack,
    context,
    timestamp: new Date().toISOString(),
  });

  // TODO: Send to monitoring service (Sentry, DataDog, etc.)
  // Example:
  // if (window.Sentry) {
  //   window.Sentry.captureException(error, { contexts: { context } });
  // }
}

/**
 * Handle async errors with logging
 */
export async function withErrorHandling<T>(
  fn: () => Promise<T>,
  context?: string
): Promise<{ data?: T; error?: string }> {
  try {
    const data = await fn();
    return { data };
  } catch (error) {
    const errorMessage = parseTransactionError(error);
    logError(error as Error, { context });
    return { error: errorMessage };
  }
}

/**
 * Retry failed operations with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  baseDelay = 1000
): Promise<T> {
  let lastError: Error | undefined;
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      
      // Don't retry user rejections or validation errors
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (msg.includes('rejected') || msg.includes('invalid')) {
        throw error;
      }
      
      if (attempt < maxRetries - 1) {
        const delay = baseDelay * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  throw lastError || new Error('Max retries exceeded');
}
