# SUI AMM Protocol with NFT LP Positions

A next-generation Decentralized Exchange (DEX) built on the Sui blockchain, featuring NFT-based Liquidity Provider (LP) positions, advanced slippage protection, and automated fee distribution.

## 🚀 Key Features

*   **Automated Market Maker (AMM):** Constant Product Market Maker (CPMM) implementation ($x * y = k$).
*   **NFT LP Positions:** Liquidity positions are represented as transferable NFTs.
    *   **Dynamic Metadata:** NFTs display real-time value and accrued fees.
    *   **Visual Representation:** Unique visual identity for each position.
*   **Slippage Protection:**
    *   **Triple-Layer Safety:** Minimum output enforcement, transaction deadlines, and price limit checks.
    *   **User Controls:** Customizable slippage tolerance and transaction deadlines.
*   **Fee Distribution:**
    *   **Real-Time Accrual:** Fees are collected per swap and tracked for each LP.
    *   **Claim Anytime:** LPs can claim accrued fees without removing liquidity.
*   **User-Friendly Interface:**
    *   **Swap:** Instant token swaps with price impact analysis.
    *   **Pools:** Create new pools, add/remove liquidity.
    *   **My Positions:** Manage your LP NFTs, view value, and claim fees.
    *   **Analytics:** Real-time protocol statistics (TVL, Active Pools).

## 🏗 Architecture

### Smart Contracts (Move)
Located in `contracts/Amm`:
*   `LiquidityPool.move`: Core AMM logic (swaps, reserves).
*   `PoolFactory.move`: Registry for creating and managing pools.
*   `LPPositionNFT.move`: NFT standard implementation for LP positions.
*   `FeeDistributor.move`: Manages fee collection and distribution.
*   `SlippageProtection.move`: Safety checks for trades.
*   `StableSwapPool.move`: (Experimental) Logic for stablecoin pairs.

### Frontend (React + Vite)
Located in `frontend/`:
*   **Framework:** React 19, Vite, TypeScript.
*   **Styling:** Tailwind CSS.
*   **State Management:** TanStack Query (React Query).
*   **Sui Integration:** `@mysten/dapp-kit`, `@mysten/sui.js`.

## 🛠 Prerequisites

*   **Node.js:** v18 or higher
*   **Sui CLI:** Installed and configured (Testnet recommended)
*   **Sui Wallet:** Browser extension (e.g., Suiet, Sui Wallet)

## 📦 Installation

1.  **Clone the repository:**
    ```bash
    git clone <repository-url>
    cd sui-amm-nft
    ```

2.  **Install Frontend Dependencies:**
    ```bash
    cd frontend
    npm install
    ```

## 🚀 Usage

### 1. Deploy Smart Contracts (Optional)
If you want to deploy your own instance of the contracts:

```bash
cd contracts/Amm
sui client publish --gas-budget 100000000
```
*Note: After deployment, update the `SUI_CONFIG` in `frontend/src/config/constants.ts` with your new package ID and object IDs.*

### 2. Run Frontend Development Server
```bash
cd frontend
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

### 3. Running Tests
*   **Unit Tests (Move):**
    ```bash
    cd contracts/Amm
    sui move test
    ```
*   **Frontend Tests:**
    ```bash
    cd frontend
    npm test
    ```

## 📂 Project Structure

```
sui-amm-nft/
├── contracts/              # Move Smart Contracts
│   └── Amm/
│       ├── sources/        # Contract source code
│       └── Move.toml       # Manifest file
├── frontend/               # React Web Application
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── pages/          # Application pages (Swap, Pools, etc.)
│   │   ├── lib/            # Utilities & Contract interactions
│   │   └── hooks/          # Custom React hooks
│   └── package.json        # Frontend dependencies
└── README.md               # Project Documentation
```

## 📄 License

MIT License. See [LICENSE](LICENSE) for details.

## 👥 Authors

*   **Aryan Patil** - *Lead Developer*
