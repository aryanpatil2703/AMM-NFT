import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Swap } from '../Swap';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Mock dapp-kit hooks to avoid wallet dependency
vi.mock('@mysten/dapp-kit', () => ({
  useCurrentAccount: () => null,
  useSignAndExecuteTransaction: () => ({ mutate: () => {} }),
}));

describe('Swap slippage persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('restores saved slippage', () => {
    localStorage.setItem('slippageTolerance', '0.01'); // 1%
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <Swap />
      </QueryClientProvider>
    );
    // Button with 1% should have selected style (bg-primary-600)
    const onePercentBtn = screen.getByText('1%');
    expect(onePercentBtn.className).toMatch(/bg-primary-600/);
  });
});
