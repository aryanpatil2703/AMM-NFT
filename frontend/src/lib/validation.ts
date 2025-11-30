/**
 * Input validation utilities for production environment
 */

import { bcs } from '@mysten/sui.js/bcs';

/**
 * Validate Sui address format
 */
export function isValidSuiAddress(address: string): boolean {
  if (!address) return false;
  
  try {
    // Remove 0x prefix if present
    const normalized = address.startsWith('0x') ? address.slice(2) : address;
    
    // Must be hex and 64 characters (32 bytes)
    if (!/^[0-9a-fA-F]{64}$/.test(normalized)) {
      return false;
    }
    
    // Try to serialize with BCS
    bcs.Address.serialize(address);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate token amount input
 */
export function validateTokenAmount(
  amount: string,
  decimals: number,
  maxBalance?: string
): { valid: boolean; error?: string } {
  // Check if empty
  if (!amount || amount.trim() === '') {
    return { valid: false, error: 'Amount is required' };
  }

  // Check if valid number
  const num = parseFloat(amount);
  if (isNaN(num)) {
    return { valid: false, error: 'Invalid amount format' };
  }

  // Check if positive
  if (num <= 0) {
    return { valid: false, error: 'Amount must be greater than 0' };
  }

  // Check decimal places
  const parts = amount.split('.');
  if (parts.length > 2) {
    return { valid: false, error: 'Invalid decimal format' };
  }
  
  if (parts.length === 2 && parts[1].length > decimals) {
    return { valid: false, error: `Maximum ${decimals} decimal places allowed` };
  }

  // Check against max balance if provided
  if (maxBalance) {
    const maxNum = parseFloat(maxBalance);
    if (num > maxNum) {
      return { valid: false, error: `Insufficient balance (max: ${maxBalance})` };
    }
  }

  return { valid: true };
}

/**
 * Validate slippage tolerance
 */
export function validateSlippage(slippage: number): { valid: boolean; error?: string } {
  if (slippage < 0) {
    return { valid: false, error: 'Slippage cannot be negative' };
  }
  
  if (slippage > 50) {
    return { valid: false, error: 'Slippage too high (max 50%)' };
  }

  if (slippage > 5) {
    return { valid: true, error: 'Warning: High slippage may result in unfavorable trades' };
  }

  return { valid: true };
}

/**
 * Validate deadline
 */
export function validateDeadline(minutes: number): { valid: boolean; error?: string } {
  if (minutes < 1) {
    return { valid: false, error: 'Deadline must be at least 1 minute' };
  }
  
  if (minutes > 1440) { // 24 hours
    return { valid: false, error: 'Deadline cannot exceed 24 hours' };
  }

  return { valid: true };
}

/**
 * Validate fee tier
 */
export function validateFeeTier(feeTier: number): boolean {
  const validTiers = [5, 30, 100]; // 0.05%, 0.3%, 1%
  return validTiers.includes(feeTier);
}

/**
 * Validate object ID format
 */
export function isValidObjectId(objectId: string): boolean {
  if (!objectId || objectId.trim() === '') return false;
  
  // Object IDs are Sui addresses
  return isValidSuiAddress(objectId);
}

/**
 * Sanitize user input
 */
export function sanitizeInput(input: string): string {
  return input.trim().replace(/[^\w\s.-]/g, '');
}

/**
 * Validate token type string format
 */
export function isValidTokenType(tokenType: string): boolean {
  if (!tokenType) return false;
  
  // Format: 0xAddress::module::Type
  const pattern = /^0x[a-f0-9]+::[a-zA-Z_][a-zA-Z0-9_]*::[a-zA-Z_][a-zA-Z0-9_]*$/i;
  return pattern.test(tokenType);
}

/**
 * Validate percentage value (0-100)
 */
export function validatePercentage(value: number): { valid: boolean; error?: string } {
  if (value < 0 || value > 100) {
    return { valid: false, error: 'Percentage must be between 0 and 100' };
  }
  return { valid: true };
}
