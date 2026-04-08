import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { LayoutMestre } from './components/LayoutMestre';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';

// Pages
import { Dashboard } from './pages/Dashboard';
import { Solicitacoes } from './pages/Solicitacoes';
import { Transferencias } from './pages/Transferencias';
import { FechamentoVendas } from './pages/FechamentoVendas';
import { Conferencia } from './pages/Conferencia';
import { HistoricoVendas } from './pages/HistoricoVendas';
import { HistoricoDevolucoes } from './pages/HistoricoDevolucoes';
import { HistoricoTransferencias } from './pages/HistoricoTransferencias';
import { EstoqueCompleto } from './pages/EstoqueCompleto';
import { Cadastros } from './pages/Cadastros';
import { SolicitacoesAbertas } from './pages/SolicitacoesAbertas';
import { Reservas } from './pages/Reservas';
import { OrganizacaoLote } from './pages/OrganizacaoLote';
import { InventarioManual } from './pages/InventarioManual';
import { FilaRegularizacao } from './pages/FilaRegularizacao';

function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <LayoutMestre>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/solicitacoes/nova" element={<Solicitacoes />} />
              <Route path="/solicitacoes/abertas" element={<SolicitacoesAbertas />} />
              <Route path="/transferencias/nova" element={<Transferencias />} />
              <Route path="/operacoes/vendas-lote" element={<FechamentoVendas />} />
              <Route path="/operacoes/conferencia" element={<Conferencia />} />
              <Route path="/historicos/vendas" element={<HistoricoVendas />} />
              <Route path="/historicos/devolucoes" element={<HistoricoDevolucoes />} />
              <Route path="/historicos/transferencias" element={<HistoricoTransferencias />} />
              <Route path="/estoque-busca" element={<EstoqueCompleto />} />
              <Route path="/reservas" element={<Reservas />} />
              <Route path="/operacoes/organizacao-lote" element={<OrganizacaoLote />} />
              <Route path="/operacoes/inventario-manual" element={<InventarioManual />} />
              <Route path="/operacoes/regularizacao" element={<FilaRegularizacao />} />
              <Route path="/cadastros" element={<Cadastros />} />
            </Routes>
          </LayoutMestre>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
