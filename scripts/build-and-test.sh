#!/bin/bash
# Build and Test Script for Sui AMM

set -e

PROJECT_DIR="/home/aryan/sui-amm-nft/contracts/Amm"

echo "════════════════════════════════════════════════════"
echo "  🏗️  Sui AMM - Build and Test"
echo "════════════════════════════════════════════════════"
echo ""

# Check if Sui CLI is installed
if ! command -v sui &> /dev/null; then
    echo "❌ Sui CLI not found!"
    echo "Please install it first:"
    echo "  ./scripts/install-sui.sh"
    exit 1
fi

echo "✅ Sui CLI version: $(sui --version)"
echo ""

# Navigate to project directory
cd "$PROJECT_DIR" || exit 1
echo "📂 Working directory: $(pwd)"
echo ""

# Clean previous build
echo "🧹 Cleaning previous build artifacts..."
rm -rf build/ 2>/dev/null || true
echo "✅ Clean complete"
echo ""

# Build the project
echo "═══════════════════════════════════════════════════"
echo "  📦 Building Contracts"
echo "═══════════════════════════════════════════════════"
echo ""

if sui move build; then
    echo ""
    echo "✅ Build successful!"
else
    echo ""
    echo "❌ Build failed!"
    exit 1
fi

echo ""
echo "═══════════════════════════════════════════════════"
echo "  🧪 Running Tests"
echo "═══════════════════════════════════════════════════"
echo ""

if sui move test; then
    echo ""
    echo "✅ All tests passed!"
else
    echo ""
    echo "❌ Some tests failed!"
    exit 1
fi

echo ""
echo "═══════════════════════════════════════════════════"
echo "  📊 Test Coverage"
echo "═══════════════════════════════════════════════════"
echo ""

sui move test --coverage || true

echo ""
echo "═══════════════════════════════════════════════════"
echo "  ⛽ Gas Profile"
echo "═══════════════════════════════════════════════════"
echo ""

sui move test --gas-profile || true

echo ""
echo "════════════════════════════════════════════════════"
echo "  ✨ SUCCESS! All checks passed! ✨"
echo "════════════════════════════════════════════════════"
echo ""
echo "Summary:"
echo "  ✅ Build: PASSED"
echo "  ✅ Tests: PASSED"
echo "  ✅ Coverage: Generated"
echo "  ✅ Gas Profile: Generated"
echo ""
echo "📁 Build artifacts: $PROJECT_DIR/build/"
echo ""
