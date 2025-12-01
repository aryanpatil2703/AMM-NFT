import { createNetworkConfig } from '@mysten/dapp-kit';
import { getFullnodeUrl } from '@mysten/sui.js/client';

const { networkConfig, useNetworkVariable, useNetworkVariables } =
  createNetworkConfig({
    testnet: {
      url: getFullnodeUrl('testnet'),
      variables: {
        packageId: import.meta.env.VITE_AMM_PACKAGE_ID,
        factoryId: import.meta.env.VITE_FACTORY_ID,
        feeStoreId: import.meta.env.VITE_FEE_STORE_ID,
        nftStoreId: import.meta.env.VITE_NFT_STORE_ID,
      },
    },
    mainnet: {
      url: getFullnodeUrl('mainnet'),
      variables: {
        packageId: '',
        factoryId: '',
        feeStoreId: '',
        nftStoreId: '',
      },
    },
  });

export { useNetworkVariable, useNetworkVariables, networkConfig };
