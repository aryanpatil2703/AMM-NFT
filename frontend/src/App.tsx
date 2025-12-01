import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SuiClientProvider, WalletProvider } from '@mysten/dapp-kit';
import { networkConfig } from './lib/networkConfig';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { Swap } from './pages/Swap';
import { Pools } from './pages/Pools';
import { PoolDetail } from './pages/PoolDetail';
import { Positions } from './pages/Positions';
import { PositionDetail } from './pages/PositionDetail';
import { Settings } from './pages/Settings';
import { Faucet } from './pages/Faucet';
import { CreatePool } from './pages/CreatePool';
import { Admin } from './pages/Admin';
import { Docs } from './pages/Docs';
import '@mysten/dapp-kit/dist/index.css';

const queryClient = new QueryClient();

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SuiClientProvider networks={networkConfig} defaultNetwork="testnet">
        <WalletProvider autoConnect>
          <Router>
            <Layout>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/swap" element={<Swap />} />
                <Route path="/pools" element={<Pools />} />
                <Route path="/pools/:poolId" element={<PoolDetail />} />
                <Route path="/positions" element={<Positions />} />
                <Route path="/positions/:positionId" element={<PositionDetail />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/faucet" element={<Faucet />} />
                <Route path="/create-pool" element={<CreatePool />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/docs" element={<Docs />} />
              </Routes>
            </Layout>
          </Router>
        </WalletProvider>
      </SuiClientProvider>
    </QueryClientProvider>
  );
}

export default App;
