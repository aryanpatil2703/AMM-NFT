# PowerShell Build and Test Script for Sui AMM

Write-Host "=== Building Sui AMM Project ===" -ForegroundColor Cyan

# Execute sui move build in WSL
$buildOutput = wsl bash -c "cd /home/aryan/sui-amm-nft/contracts/Amm && ~/.cargo/bin/sui move build 2>&1"
Write-Host $buildOutput

# Check if build succeeded
if ($LASTEXITCODE -eq 0) {
    Write-Host "`n=== Build Successful! Running Tests ===`n" -ForegroundColor Green
    
    # Execute sui move test in WSL  
    $testOutput = wsl bash -c "cd /home/aryan/sui-amm-nft/contracts/Amm && ~/.cargo/bin/sui move test 2>&1"
    Write-Host $testOutput
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "`n=== All Tests Passed! ===`n" -ForegroundColor Green
        
        Write-Host "=== Generating Coverage Report ===" -ForegroundColor Cyan
        $coverageOutput = wsl bash -c "cd /home/aryan/sui-amm-nft/contracts/Amm && ~/.cargo/bin/sui move test --coverage 2>&1"
        Write-Host $coverageOutput
        
        $summaryOutput = wsl bash -c "cd /home/aryan/sui-amm-nft/contracts/Amm && ~/.cargo/bin/sui move coverage summary 2>&1"
        Write-Host $summaryOutput
    } else {
        Write-Host "`n=== Tests Failed ===`n" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "`n=== Build Failed ===`n" -ForegroundColor Red
    exit 1
}
