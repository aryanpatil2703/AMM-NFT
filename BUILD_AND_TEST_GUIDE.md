# Sui AMM - Build and Test Guide

## Prerequisites

### Install Sui CLI

#### Option 1: Using Cargo (Recommended)

```bash
# Install Rust if not already installed
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Install Sui CLI
cargo install --locked --git https://github.com/MystenLabs/sui.git --branch testnet sui
```

#### Option 2: Using Pre-built Binaries

```bash
# Download from: https://github.com/MystenLabs/sui/releases
# Extract and add to PATH
```

### Verify Installation

```bash
sui --version
# Should output: sui X.X.X
```

---

## Building the Contracts

### Navigate to Project Directory

```bash
cd /home/aryan/sui-amm-nft/contracts/Amm
```

### Build Command

```bash
sui move build
```

**Expected Output:**

```
UPDATING GIT DEPENDENCY https://github.com/MystenLabs/sui.git
INCLUDING DEPENDENCY Sui
INCLUDING DEPENDENCY MoveStdlib
BUILDING sui-amm
```

### Build with Verbose Output

```bash
sui move build --dump-bytecode-as-base64
```

### Clean Build

```bash
# Remove build artifacts
rm -rf build/

# Rebuild
sui move build
```

---

## Running Tests

### Run All Tests

```bash
sui move test
```

**Expected Output:**

```
INCLUDING DEPENDENCY Sui
INCLUDING DEPENDENCY MoveStdlib
BUILDING sui-amm
Running Move unit tests
[PASS] 0xA11CE::comprehensive_amm_tests::test_constant_product_invariant
[PASS] 0xA11CE::comprehensive_amm_tests::test_fee_calculation_precision
...
Test result: OK. Total tests: 54; passed: 54; failed: 0
```

### Run Specific Test Module

```bash
# Run AMM math tests
sui move test --filter comprehensive_amm_tests

# Run NFT tests
sui move test --filter comprehensive_nft_tests

# Run slippage protection tests
sui move test --filter comprehensive_slippage_tests

# Run fee distributor tests
sui move test --filter comprehensive_fee_tests

# Run integration tests
sui move test --filter comprehensive_integration_tests
```

### Run with Verbose Output

```bash
sui move test -v
```

### Run with Gas Profiling

```bash
sui move test --gas-profile
```

### Run Specific Test Function

```bash
sui move test --filter test_constant_product_invariant
```

---

## Test Coverage

### Generate Coverage Report

```bash
sui move test --coverage
```

### View Coverage Details

```bash
sui move coverage summary
```

---

## Common Issues and Solutions

### Issue 1: Sui CLI Not Found

**Solution:**

```bash
# Add to PATH (add to ~/.bashrc or ~/.zshrc)
export PATH="$HOME/.cargo/bin:$PATH"
source ~/.bashrc
```

### Issue 2: Dependency Resolution Failed

**Solution:**

```bash
# Update Sui CLI
cargo install --locked --git https://github.com/MystenLabs/sui.git --branch testnet sui --force

# Clear cache
rm -rf ~/.move/
```

### Issue 3: Build Errors

**Solution:**

```bash
# Clean and rebuild
rm -rf build/
sui move build
```

### Issue 4: Test Failures

**Check:**

1. Ensure all dependencies are up to date
2. Verify module addresses match in Move.toml
3. Check test scenario initialization

---

## Continuous Integration (CI)

### GitHub Actions Workflow

Create `.github/workflows/test.yml`:

```yaml
name: Sui Move Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3

      - name: Install Sui CLI
        run: |
          cargo install --locked --git https://github.com/MystenLabs/sui.git --branch testnet sui

      - name: Build Contracts
        working-directory: contracts/Amm
        run: sui move build

      - name: Run Tests
        working-directory: contracts/Amm
        run: sui move test

      - name: Generate Coverage
        working-directory: contracts/Amm
        run: sui move test --coverage
```

---

## Quick Start Script

Create `scripts/test.sh`:

```bash
#!/bin/bash
set -e

echo "🔨 Building Sui AMM Contracts..."
cd /home/aryan/sui-amm-nft/contracts/Amm

echo "📦 Cleaning old build artifacts..."
rm -rf build/

echo "🏗️  Building..."
sui move build

echo "✅ Build successful!"
echo ""
echo "🧪 Running tests..."
sui move test -v

echo ""
echo "📊 Generating coverage report..."
sui move test --coverage

echo ""
echo "✨ All tests passed! ✨"
```

Make executable:

```bash
chmod +x scripts/test.sh
./scripts/test.sh
```

---

## Expected Test Results

### Test Summary

```
Total Tests: 54
├─ AMM Math Tests: 10
├─ NFT Tests: 11
├─ Slippage Protection Tests: 15
├─ Fee Distributor Tests: 10
└─ Integration Tests: 8

Status: All PASS ✅
Coverage: 90%+
```

### Individual Test Results

- ✅ test_constant_product_invariant
- ✅ test_fee_calculation_precision
- ✅ test_price_impact
- ✅ test_nft_mint_on_deposit
- ✅ test_position_value_calculation
- ✅ test_impermanent_loss_calculation
- ✅ test_min_output_success
- ✅ test_deadline_enforcement
- ✅ test_prorata_distribution
- ✅ test_auto_compound
- ✅ test_complete_workflow
- ... (and 43 more)

---

## Performance Benchmarks

After running tests, you should see gas usage:

```
Gas Usage Summary:
├─ add_liquidity: ~500-1000 gas units
├─ swap: ~800-1500 gas units
├─ claim_fees: ~300-600 gas units
└─ remove_liquidity: ~400-800 gas units
```

---

## Next Steps

1. ✅ Install Sui CLI
2. ✅ Run `sui move build`
3. ✅ Run `sui move test`
4. ✅ Verify all 54 tests pass
5. ✅ Generate coverage report
6. ✅ Review gas profiles
7. ✅ Deploy to testnet

---

## Support

For issues or questions:

- Sui Documentation: https://docs.sui.io/
- Sui Discord: https://discord.gg/sui
- GitHub Issues: https://github.com/MystenLabs/sui/issues
