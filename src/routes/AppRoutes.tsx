import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import styled from 'styled-components';
import { useAuth } from '../context/AuthContext';
import { Home } from '../pages/Home';
import { Login } from '../pages/Login';
import { MainGeral } from '../pages/Outlet';

const LoadingBoxStl = styled.div`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const PlaceholderPageStl = styled.div`
  max-width: 720px;
  margin: 0 auto;
  padding: ${({ theme }) => theme.spacing.xl};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.lg};
  color: ${({ theme }) => theme.colors.textSecondary};
`;

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingBoxStl>Carregando sessão...</LoadingBoxStl>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingBoxStl>Carregando sessão...</LoadingBoxStl>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <RequireAuth>
              <MainGeral />
            </RequireAuth>
          }
        >
          <Route index element={<Home />} />
          <Route path="solo" element={<PlaceholderPageStl>Modo Solo (em construção na SIR-235)</PlaceholderPageStl>} />
          <Route path="sala/:code" element={<PlaceholderPageStl>Sala LAN (em construção na SIR-235)</PlaceholderPageStl>} />
          <Route path="historico" element={<PlaceholderPageStl>Histórico e Recordes (em construção na SIR-235)</PlaceholderPageStl>} />
          <Route
            path="admin"
            element={
              <RequireAdmin>
                <PlaceholderPageStl>Painel Admin (em construção na SIR-235)</PlaceholderPageStl>
              </RequireAdmin>
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
