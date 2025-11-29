#!/bin/bash
# Build and test script for Sui AMM

echo "=== Building Sui AMM Project ==="
sui move build

if [ $? -eq 0 ]; then
    echo ""
    echo "=== Build Successful! Running Tests ==="
    sui move test
    
    if [ $? -eq 0 ]; then
        echo ""
        echo "=== All Tests Passed! ==="
        echo ""
        echo "=== Generating Coverage Report ==="
        sui move test --coverage
        sui move coverage summary
    else
        echo ""
        echo "=== Tests Failed ==="
        exit 1
    fi
else
    echo ""
    echo "=== Build Failed ==="
    exit 1
fi
