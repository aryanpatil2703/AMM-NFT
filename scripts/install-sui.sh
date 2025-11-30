#!/bin/bash
# Sui CLI Installation Script for Ubuntu/WSL

set -e

echo "🚀 Installing Sui CLI..."
echo ""

# Check if Rust is installed
if ! command -v cargo &> /dev/null; then
    echo "📦 Rust not found. Installing Rust..."
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
    source $HOME/.cargo/env
    echo "✅ Rust installed successfully!"
else
    echo "✅ Rust already installed: $(cargo --version)"
fi

echo ""
echo "📥 Installing Sui CLI from GitHub..."
cargo install --locked --git https://github.com/MystenLabs/sui.git --branch testnet sui

echo ""
echo "🔧 Adding Sui to PATH..."
if ! grep -q '.cargo/bin' ~/.bashrc; then
    echo 'export PATH="$HOME/.cargo/bin:$PATH"' >> ~/.bashrc
fi

source ~/.bashrc

echo ""
echo "✅ Sui CLI installed successfully!"
echo ""
sui --version
echo ""
echo "🎉 Installation complete!"
echo ""
echo "Next steps:"
echo "1. cd /home/aryan/sui-amm-nft/contracts/Amm"
echo "2. sui move build"
echo "3. sui move test"
