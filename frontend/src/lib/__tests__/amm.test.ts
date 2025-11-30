import { describe, it, expect } from 'vitest';
import { calculateExpectedOutput, calculatePriceImpact, calculateRequiredY, calculateLPTokens } from '../sui';

describe('AMM math utilities', () => {
  it('calculateExpectedOutput basic constant product', () => {
    const out = calculateExpectedOutput(100, 10000, 20000, 30); // fee 0.30%
    expect(out).toBeGreaterThan(190);
    expect(out).toBeLessThan(200); // rough bounds
  });

  it('calculateExpectedOutput zero reserves gives 0', () => {
    expect(calculateExpectedOutput(100, 0, 0)).toBe(0);
  });

  it('calculatePriceImpact small trade low impact', () => {
    const impact = calculatePriceImpact(10, 10000, 20000);
    expect(impact).toBeGreaterThan(0);
    expect(impact).toBeLessThan(0.1);
  });

  it('calculatePriceImpact zero reserves returns 0', () => {
    expect(calculatePriceImpact(10, 0, 0)).toBe(0);
  });

  it('calculateRequiredY maintains ratio', () => {
    const required = calculateRequiredY(500, 10000, 20000);
    expect(required).toEqual(1000);
  });

  it('calculateLPTokens first LP sqrt', () => {
    const lp = calculateLPTokens(1000, 2000, 0, 0, 0);
    expect(Math.round(lp)).toEqual(Math.round(Math.sqrt(1000 * 2000)));
  });

  it('calculateLPTokens subsequent LP min of proportional', () => {
    const lp = calculateLPTokens(1000, 2000, 10000, 20000, 5000);
    // proportional by X: (1000*5000)/10000 = 500
    // proportional by Y: (2000*5000)/20000 = 500
    expect(lp).toEqual(500);
  });
});
