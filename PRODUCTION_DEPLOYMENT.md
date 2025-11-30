# Production Deployment Guide

## Overview

This guide covers deploying the Sui AMM with LP NFT positions to production. The frontend is production-ready with proper validation, error handling, and real on-chain data integration.

## Prerequisites

- Node.js 18+ and npm/yarn
- Sui CLI installed and configured
- Deployed smart contracts on target network (testnet/mainnet)
- Wallet with sufficient SUI for gas fees

## Production Checklist

### 1. Smart Contract Deployment

```bash
# Deploy to testnet/mainnet
cd contracts/Amm
sui move build
sui client publish --gas-budget 500000000

# Save the following from deployment output:
# - Package ID
# - Factory object ID (owned object)
# - FeeStore object ID (shared object)
# - NFTStore object ID (shared object)
```

### 2. Environment Configuration

Create `.env.production` file:

```bash
# Network Configuration
VITE_SUI_NETWORK_URL=https://fullnode.mainnet.sui.io:443
# For testnet: https://fullnode.testnet.sui.io:443

# Deployed Contract IDs (REQUIRED)
VITE_PACKAGE_ID=0xYOUR_PACKAGE_ID
VITE_FACTORY_ID=0xYOUR_FACTORY_ID
VITE_FEE_STORE_ID=0xYOUR_FEE_STORE_ID
VITE_NFT_STORE_ID=0xYOUR_NFT_STORE_ID

# System Objects
VITE_CLOCK_ID=0x6

# Optional: Pre-configured pools for popular pairs
VITE_DEMO_POOL_1=0xYOUR_POOL_ID
VITE_DEMO_POOL_2=0xYOUR_POOL_ID

# Feature Flags
VITE_ENABLE_ANALYTICS=true
VITE_ENABLE_ERROR_REPORTING=true
```

### 3. Token Configuration

Update `src/config/constants.ts` with production tokens:

```typescript
export const DEMO_TOKENS = [
  {
    address: '0x2::sui::SUI',
    symbol: 'SUI',
    name: 'Sui',
    decimals: 9,
    logoUrl: '/tokens/sui.svg',
  },
  {
    address: '0xYOUR_TOKEN_ADDRESS::module::TokenType',
    symbol: 'USDC',
    name: 'USD Coin',
    decimals: 6,
    logoUrl: '/tokens/usdc.svg',
  },
  // Add more production tokens
];
```

### 4. Build and Test

```bash
cd frontend

# Install dependencies
npm install

# Run tests
npm test

# Type check
npm run build -- --mode production

# Preview production build locally
npm run preview
```

### 5. Security Hardening

#### Input Validation
- ✅ All user inputs validated (amounts, addresses, slippage)
- ✅ Token amounts checked against balances
- ✅ Address format validation with BCS
- ✅ Range validation for slippage and deadlines

#### Error Handling
- ✅ Transaction errors parsed and user-friendly
- ✅ Network errors with retry logic
- ✅ Graceful fallbacks for missing data
- ✅ Error logging for debugging

#### Rate Limiting
Consider adding rate limiting for:
- Pool creation (prevent spam)
- Swap transactions (prevent DOS)
- RPC calls (respect node limits)

### 6. Monitoring Setup

#### Error Tracking
Integrate Sentry or similar:

```typescript
// src/lib/errorHandling.ts
import * as Sentry from '@sentry/react';

Sentry.init({
  dsn: process.env.VITE_SENTRY_DSN,
  environment: process.env.NODE_ENV,
});
```

#### Analytics
Integrate Google Analytics or Mixpanel:

```typescript
// Track important events
analytics.track('Swap Executed', {
  tokenFrom: 'SUI',
  tokenTo: 'USDC',
  amount: 100,
});
```

#### Performance Monitoring
- Use React DevTools Profiler
- Monitor bundle size (target < 500KB)
- Track Core Web Vitals

### 7. Deployment Options

#### Option A: Vercel (Recommended)

```bash
# Install Vercel CLI
npm install -g vercel

# Deploy
cd frontend
vercel --prod
```

Configuration (`vercel.json`):

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite",
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ],
  "env": {
    "VITE_SUI_NETWORK_URL": "@sui_network_url",
    "VITE_PACKAGE_ID": "@package_id"
  }
}
```

#### Option B: Netlify

```bash
# Install Netlify CLI
npm install -g netlify-cli

# Deploy
cd frontend
netlify deploy --prod
```

Configuration (`netlify.toml`):

```toml
[build]
  command = "npm run build"
  publish = "dist"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

#### Option C: IPFS (Decentralized)

```bash
# Build production bundle
npm run build

# Upload to IPFS
npx ipfs-deploy dist/

# Access via IPFS gateway
# https://gateway.pinata.cloud/ipfs/YOUR_HASH
```

#### Option D: Self-Hosted (Nginx)

```nginx
server {
    listen 80;
    server_name your-domain.com;
    root /var/www/amm-frontend/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Gzip compression
    gzip on;
    gzip_types text/css application/javascript application/json;

    # Cache static assets
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

### 8. Post-Deployment Verification

#### Functionality Tests
- [ ] Wallet connects successfully
- [ ] Pool list loads from factory
- [ ] Token metadata fetched correctly
- [ ] Swap executes with real liquidity
- [ ] Add liquidity creates NFT position
- [ ] Remove liquidity burns tokens
- [ ] Fee claiming works
- [ ] Position transfer succeeds
- [ ] All error states handled gracefully

#### Performance Tests
- [ ] Initial load < 3 seconds
- [ ] Time to Interactive < 5 seconds
- [ ] Bundle size < 1MB
- [ ] Lighthouse score > 90

#### Security Tests
- [ ] No exposed secrets in bundle
- [ ] CSP headers configured
- [ ] HTTPS enabled
- [ ] XSS prevention verified

### 9. Maintenance

#### Regular Updates
- Monitor Sui SDK updates
- Update dependencies monthly
- Review security advisories
- Test on testnet before mainnet

#### Backup Strategy
- Keep contract source code in version control
- Document all object IDs
- Backup .env files securely
- Maintain deployment scripts

#### Incident Response
1. Monitor error rates
2. Have rollback plan ready
3. Keep emergency contact list
4. Document common issues

### 10. Scaling Considerations

#### RPC Optimization
- Use dedicated RPC node (not public endpoints)
- Implement request batching
- Cache frequently accessed data
- Use GraphQL for complex queries

#### CDN Setup
- Serve static assets via CDN
- Use edge caching for API responses
- Implement geographic routing

#### Load Balancing
- Multiple frontend instances
- Database for caching pool data
- Redis for session management

## Common Issues

### Issue: "Missing required environment variable"
**Solution**: Ensure all VITE_* variables are set in .env file

### Issue: "Insufficient gas for transaction"
**Solution**: User needs more SUI for gas fees

### Issue: "Pool not found"
**Solution**: Pool ID in .env is incorrect or pool doesn't exist

### Issue: "Transaction failed with slippage error"
**Solution**: Increase slippage tolerance or refresh quote

## Support

For issues or questions:
- GitHub Issues: [your-repo]/issues
- Discord: [your-discord-link]
- Docs: [your-docs-site]

## License

[Your License]
