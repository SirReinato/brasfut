import { Outlet } from 'react-router-dom';
import styled from 'styled-components';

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
  padding: ${({ theme }) => `${theme.spacing.md} ${theme.spacing.xl}`};
  background-color: ${({ theme }) => theme.colors.surface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
`;

const BrandTituloStl = styled.span`
  font-size: 1.125rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const VersionBadgeStl = styled.span`
  font-size: ${({ theme }) => theme.typography.caption.fontSize};
  color: ${({ theme }) => theme.colors.textSecondary};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.full};
  padding: 2px 10px;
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
  const version = import.meta.env.VITE_APP_VERSION ?? '0.0.1';

  return (
    <LayoutWrapperStl>
      <HeaderGeralStl>
        <BrandTituloStl>Brasfut</BrandTituloStl>
        <VersionBadgeStl>v{version}</VersionBadgeStl>
      </HeaderGeralStl>
      <MainContentStl>
        <Outlet />
      </MainContentStl>
      <FooterGeralStl>Brasfut · v{version}</FooterGeralStl>
    </LayoutWrapperStl>
  );
}
