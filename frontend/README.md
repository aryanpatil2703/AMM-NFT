# Sui AMM Frontend

A modern, feature-rich frontend for the Sui AMM protocol with LP position NFTs and comprehensive slippage protection.

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Open http://localhost:5173
```

## 📋 Prerequisites

- Node.js 18+ and npm
- Sui wallet (Sui Wallet, Ethos, etc.)
- Testnet SUI tokens

## ⚙️ Configuration

Copy `.env.example` to `.env` and update with your contract addresses:

```env
VITE_PACKAGE_ID=0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d
VITE_FACTORY_ID=<your_factory_object_id>
VITE_FEE_STORE_ID=<your_fee_store_id>
VITE_NFT_STORE_ID=<your_nft_store_id>
```

## 🎨 Features

### For Traders ✅
- Instant token swaps with real-time quotes
- Triple slippage protection
- Price impact calculation
- Customizable slippage tolerance
- Swap history tracking

### For Liquidity Providers ✅
- LP position NFTs with dynamic metadata
- Real-time position value & fees
- Impermanent loss tracking
- Claim or auto-compound fees
- Partial/full liquidity removal

### For Pool Creators ✅
- Easy pool creation (0.05%, 0.3%, 1% fees)
- Initial liquidity provision
- Creator fee earnings

## 📁 Project Structure

```
src/
├── components/     # Layout, WalletConnect
├── pages/          # Home, Swap, Pools, Positions, etc.
├── lib/            # Sui SDK utilities
├── config/         # Constants
└── App.tsx         # Main router
```

## 🔗 Links

- **Contract**: https://testnet.suivision.xyz/package/0x13e30f26...
- **GitHub**: https://github.com/aryanpatil2703/AMM-NFT

---

Built with React + TypeScript + Vite + TailwindCSS + Sui SDK

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
