# Contract Mapping

This document lists the deployed package and object IDs for the Sui AMM project.

| Name                  | ID                                                                       | Notes                               |
| --------------------- | ------------------------------------------------------------------------ | ----------------------------------- |
| **Package ID**        | `0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d` | Published package from `sui client publish` |
| **Factory Object ID** | *To be initialized*                                                      | Created by `PoolFactory::initialize`      |
| **Fee Store Object ID** | *To be initialized*                                                    | Created by `FeeDistributor::initialize`   |
| **NFT Store Object ID** | *To be initialized*                                                    | Created by `LPPositionNFT::initialize`    |

## Initialization

The shared objects (`Factory`, `FeeStore`, `NFTStore`) are not created automatically on package publication. They need to be initialized by calling their respective `initialize` functions:

```bash
# Initialize Factory
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module PoolFactory \
  --function initialize \
  --gas-budget 100000000

# Initialize FeeStore
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module FeeDistributor \
  --function initialize \
  --gas-budget 100000000

# Initialize NFTStore  
sui client call \
  --package 0x13e30f26b11b98865af3099fd50baec4d64a2cb98e6d42d7715f318eda25c24d \
  --module LPPositionNFT \
  --function initialize \
  --gas-budget 100000000
```

After running these commands, update the `.env` file with the generated object IDs.
