import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import styled from 'styled-components';
import { useAuth } from '../context/AuthContext';
import { Admin } from '../pages/Admin';
import { History } from '../pages/History';
import { Home } from '../pages/Home';
import { Login } from '../pages/Login';
import { MainGeral } from '../pages/Outlet';
import { Room } from '../pages/Room';
import { Solo } from '../pages/Solo';

const LoadingBoxStl = styled.div`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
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
          <Route path="solo" element={<Solo />} />
          <Route path="sala/:code" element={<Room />} />
          <Route path="historico" element={<History />} />
          <Route
            path="admin"
            element={
              <RequireAdmin>
                <Admin />
              </RequireAdmin>
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
