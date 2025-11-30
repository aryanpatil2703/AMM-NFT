#!/bin/bash

# Frontend-Backend Integration Setup & Test Script
# This script helps initialize shared objects and test end-to-end functionality

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

PKG="0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d"

echo -e "${GREEN}╔════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║  Sui AMM Frontend-Backend Integration Setup & Test    ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════╝${NC}"
echo ""

# ============================================================================
# STEP 1: Check Prerequisites
# ============================================================================

echo -e "${YELLOW}[STEP 1]${NC} Checking prerequisites..."

# Check sui CLI
if ! command -v sui &> /dev/null; then
    echo -e "${RED}❌ sui CLI not found${NC}"
    exit 1
fi
echo -e "${GREEN}✅ sui CLI found${NC}"

# Check active address
ADDRESS=$(sui client active-address)
echo -e "${GREEN}✅ Active address: $ADDRESS${NC}"

# Check balance
BALANCE=$(sui client gas --json | jq -r '[.[] | .mistBalance | tonumber] | add')
BALANCE_SUI=$(echo "scale=2; $BALANCE / 1000000000" | bc)
echo -e "${GREEN}✅ Balance: $BALANCE_SUI SUI${NC}"

if (( $(echo "$BALANCE_SUI < 0.1" | bc -l) )); then
    echo -e "${RED}⚠️  Low balance! Get testnet SUI from Discord faucet${NC}"
fi

echo ""

# ============================================================================
# STEP 2: Search for Shared Objects
# ============================================================================

echo -e "${YELLOW}[STEP 2]${NC} Searching for shared objects..."

# Function to find object by type
find_object_by_type() {
    local type_suffix=$1
    sui client objects --json 2>/dev/null | \
        jq -r ".[] | select(.data.type | contains(\"$PKG::$type_suffix\")) | .data.objectId" | \
        head -1
}

FACTORY_ID=$(find_object_by_type "PoolFactory::Factory")
FEE_STORE_ID=$(find_object_by_type "FeeDistributor::FeeStore")
NFT_STORE_ID=$(find_object_by_type "LPPositionNFT::NFTStore")

if [ -n "$FACTORY_ID" ]; then
    echo -e "${GREEN}✅ Factory found: $FACTORY_ID${NC}"
else
    echo -e "${YELLOW}⚠️  Factory not found (needs initialization)${NC}"
fi

if [ -n "$FEE_STORE_ID" ]; then
    echo -e "${GREEN}✅ FeeStore found: $FEE_STORE_ID${NC}"
else
    echo -e "${YELLOW}⚠️  FeeStore not found (needs initialization)${NC}"
fi

if [ -n "$NFT_STORE_ID" ]; then
    echo -e "${GREEN}✅ NFTStore found: $NFT_STORE_ID${NC}"
else
    echo -e "${YELLOW}⚠️  NFTStore not found (needs initialization)${NC}"
fi

echo ""

# ============================================================================
# STEP 3: Initialize Missing Objects (IF NEEDED)
# ============================================================================

if [ -z "$FACTORY_ID" ] || [ -z "$FEE_STORE_ID" ] || [ -z "$NFT_STORE_ID" ]; then
    echo -e "${YELLOW}[STEP 3]${NC} Some shared objects are missing."
    echo ""
    echo "These objects are created during contract deployment via init() functions."
    echo "They should already exist if deployment was successful."
    echo ""
    echo -e "${YELLOW}Possible solutions:${NC}"
    echo "1. Check if objects are owned by deployer (not shared yet)"
    echo "2. Re-publish the package"
    echo "3. Add entry functions to manually create shared objects"
    echo ""
    
    read -p "Do you want to check ALL objects (y/n)? " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo "Your objects:"
        sui client objects | grep -E "($PKG|Factory|FeeStore|NFTStore)" || echo "No matching objects found"
    fi
    
    echo ""
    echo -e "${RED}❌ Cannot proceed without shared objects${NC}"
    echo ""
    echo "Next steps:"
    echo "1. If objects exist but not showing up, they may be owned objects"
    echo "2. Contact on Discord or check deployment logs"
    echo "3. See INTEGRATION_TEST_REPORT.md for initialization guide"
    exit 1
fi

echo ""

# ============================================================================
# STEP 4: Update Frontend .env
# ============================================================================

echo -e "${YELLOW}[STEP 4]${NC} Updating frontend .env file..."

cat > frontend/.env << EOF
# Sui Network Configuration
VITE_SUI_RPC_URL=https://fullnode.testnet.sui.io:443
VITE_NETWORK=testnet

# Deployed Contract Addresses
VITE_PACKAGE_ID=$PKG

# Shared Objects
VITE_FACTORY_ID=$FACTORY_ID
VITE_FEE_STORE_ID=$FEE_STORE_ID
VITE_NFT_STORE_ID=$NFT_STORE_ID

# Demo Pool IDs (will be set after pool creation)
VITE_DEMO_POOL_1=
VITE_DEMO_POOL_2=

# Clock Object (Sui system object)
VITE_CLOCK_ID=0x6
EOF

echo -e "${GREEN}✅ .env updated with object IDs${NC}"
echo ""

# ============================================================================
# STEP 5: Test Pool Creation (Optional)
# ============================================================================

echo -e "${YELLOW}[STEP 5]${NC} Pool Creation Test (Optional)"
echo ""
read -p "Do you want to create a test pool? (y/n) " -n 1 -r
echo

if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "Creating SUI/USDC test pool..."
    echo ""
    
    # This would create a pool via CLI
    # But since we need token coins, this is just a template
    
    echo -e "${YELLOW}To create a pool, you need:${NC}"
    echo "1. Two different token types (addresses)"
    echo "2. Initial liquidity amounts"
    echo "3. Fee tier (5, 30, or 100 bps)"
    echo ""
    echo "Example CLI command:"
    echo ""
    echo "sui client call \\"
    echo "  --package $PKG \\"
    echo "  --module PoolFactory \\"
    echo "  --function create_pool \\"
    echo "  --args $FACTORY_ID <TOKEN_X_ADDR> <TOKEN_Y_ADDR> 30 1000000000 2000000000 \\"
    echo "  --gas-budget 100000000"
    echo ""
    echo -e "${YELLOW}Or use the frontend Create Pool page!${NC}"
fi

echo ""

# ============================================================================
# STEP 6: Integration Status Summary
# ============================================================================

echo -e "${YELLOW}[STEP 6]${NC} Integration Status Summary"
echo ""
echo "╔════════════════════════════════════════════════════════╗"
echo "║              INTEGRATION STATUS                         ║"
echo "╚════════════════════════════════════════════════════════╝"
echo ""

echo -e "${GREEN}✅ READY:${NC}"
echo "  - Smart contracts deployed"
echo "  - Frontend built and configured"
echo "  - Shared objects located"
echo "  - Transaction builders created"
echo ""

if [ -n "$FACTORY_ID" ] && [ -n "$FEE_STORE_ID" ] && [ -n "$NFT_STORE_ID" ]; then
    echo -e "${GREEN}✅ NEXT STEPS:${NC}"
    echo "  1. Start frontend: cd frontend && npm run dev"
    echo "  2. Connect wallet (Sui Wallet or Ethos)"
    echo "  3. Create a test pool"
    echo "  4. Add liquidity (receive NFT)"
    echo "  5. Execute swaps"
    echo "  6. Claim fees"
    echo ""
    echo -e "${GREEN}🎉 You're ready to test!${NC}"
else
    echo -e "${RED}❌ BLOCKED:${NC}"
    echo "  - Missing shared objects"
    echo "  - See INTEGRATION_TEST_REPORT.md for solutions"
fi

echo ""
echo "════════════════════════════════════════════════════════"
echo ""

# ============================================================================
# STEP 7: Quick Feature Test Checklist
# ============================================================================

echo -e "${YELLOW}[STEP 7]${NC} Feature Test Checklist"
echo ""
echo "Test these features in order:"
echo ""
echo "[ ] 1. Wallet Connection"
echo "      - Go to http://localhost:5174"
echo "      - Click 'Connect Wallet'"
echo "      - Approve connection"
echo ""
echo "[ ] 2. Pool Creation"
echo "      - Go to /create-pool"
echo "      - Select tokens (use SUI for testing)"
echo "      - Set fee tier (0.3%)"
echo "      - Add initial liquidity"
echo "      - Sign transaction"
echo ""
echo "[ ] 3. View Pools"
echo "      - Go to /pools"
echo "      - See your created pool"
echo "      - Click to view details"
echo ""
echo "[ ] 4. Add Liquidity"
echo "      - In pool detail, click 'Add Liquidity'"
echo "      - Enter amounts"
echo "      - Receive LP Position NFT"
echo ""
echo "[ ] 5. View Positions"
echo "      - Go to /positions"
echo "      - See your NFT"
echo "      - View details"
echo ""
echo "[ ] 6. Swap"
echo "      - Go to /swap"
echo "      - Select tokens"
echo "      - Enter amount"
echo "      - Set slippage"
echo "      - Execute swap"
echo ""
echo "[ ] 7. Claim Fees"
echo "      - Go to position detail"
echo "      - Click 'Claim Fees'"
echo "      - See balance update"
echo ""
echo "[ ] 8. Auto-Compound"
echo "      - In position detail"
echo "      - Click 'Auto-Compound'"
echo "      - See LP amount increase"
echo ""
echo "════════════════════════════════════════════════════════"
echo ""

echo -e "${GREEN}Setup complete!${NC}"
echo ""
echo "Files created/updated:"
echo "  - frontend/.env (with object IDs)"
echo "  - See INTEGRATION_TEST_REPORT.md for detailed analysis"
echo ""
echo "Start testing: cd frontend && npm run dev"
echo ""
