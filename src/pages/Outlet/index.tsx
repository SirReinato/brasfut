import { version as APP_VERSION } from '../../../package.json';
import { Link, Outlet, useLocation } from 'react-router-dom';
import styled from 'styled-components';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';

const LayoutWrapperStl = styled.div`
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: ${({ theme }) => theme.colors.background};
`;

const HeaderGeralStl = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => `${theme.spacing.md} ${theme.spacing.xl}`};
  background-color: ${({ theme }) => theme.colors.surface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
`;

const NavGrupoStl = styled.nav`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
`;

const BrandTituloStl = styled(Link)`
  font-size: 1.125rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  margin-right: ${({ theme }) => theme.spacing.sm};
`;

const NavLinkStl = styled(Link)<{ $active?: boolean }>`
  font-size: 0.9rem;
  padding: 6px 10px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  color: ${({ theme, $active }) => ($active ? theme.colors.textPrimary : theme.colors.textSecondary)};
  background-color: ${({ theme, $active }) => ($active ? theme.colors.surfaceAlt : 'transparent')};
  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

const StatusGrupoStl = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const WsBadgeStl = styled.span<{ $online: boolean }>`
  font-size: ${({ theme }) => theme.typography.caption.fontSize};
  color: ${({ $online }) => ($online ? '#3fb950' : '#f85149')};
  border: 1px solid ${({ $online }) => ($online ? 'rgba(63, 185, 80, 0.4)' : 'rgba(248, 81, 73, 0.4)')};
  border-radius: ${({ theme }) => theme.borderRadius.full};
  padding: 2px 10px;
`;

const VersionBadgeStl = styled.span`
  font-size: ${({ theme }) => theme.typography.caption.fontSize};
  color: ${({ theme }) => theme.colors.textSecondary};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.full};
  padding: 2px 10px;
`;

const UserNameStl = styled.span`
  font-size: ${({ theme }) => theme.typography.caption.fontSize};
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const BotaoSairStl = styled.button`
  background: ${({ theme }) => theme.buttons.secondary.background};
  color: ${({ theme }) => theme.buttons.secondary.color};
  border: ${({ theme }) => theme.buttons.secondary.border};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  padding: 6px 12px;
  font-size: 0.85rem;
  &:hover {
    background: ${({ theme }) => theme.buttons.secondary.hoverBackground};
  }
`;

const MainContentStl = styled.main`
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: ${({ theme }) => theme.spacing.xl};
`;

const FooterGeralStl = styled.footer`
  padding: ${({ theme }) => `${theme.spacing.md} ${theme.spacing.xl}`};
  background-color: ${({ theme }) => theme.colors.surface};
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: ${({ theme }) => theme.typography.caption.fontSize};
  text-align: center;
`;

export function MainGeral() {
  const version = APP_VERSION;
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const location = useLocation();

  return (
    <LayoutWrapperStl>
      <HeaderGeralStl>
        <NavGrupoStl>
          <BrandTituloStl to="/">Brasfut</BrandTituloStl>
          <NavLinkStl to="/" $active={location.pathname === '/'}>
            Lobby
          </NavLinkStl>
          <NavLinkStl to="/historico" $active={location.pathname === '/historico'}>
            Histórico
          </NavLinkStl>
          {user?.role === 'admin' && (
            <NavLinkStl to="/admin" $active={location.pathname === '/admin'}>
              Admin
            </NavLinkStl>
          )}
        </NavGrupoStl>
        <StatusGrupoStl>
          <WsBadgeStl data-testid="ws-status" $online={connected}>
            {connected ? 'WS: Online' : 'WS: Offline'}
          </WsBadgeStl>
          {user && <UserNameStl>{user.displayName}</UserNameStl>}
          <VersionBadgeStl>v{version}</VersionBadgeStl>
          <BotaoSairStl type="button" onClick={() => void logout()}>
            Sair
          </BotaoSairStl>
        </StatusGrupoStl>
      </HeaderGeralStl>
      <MainContentStl>
        <Outlet />
      </MainContentStl>
      <FooterGeralStl>Brasfut · v{version}</FooterGeralStl>
    </LayoutWrapperStl>
  );
}
