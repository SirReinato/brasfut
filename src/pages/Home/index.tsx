import { useEffect, useState } from 'react';
import styled from 'styled-components';

const ContainerHomeStl = styled.section`
  max-width: 720px;
  width: 100%;
  margin: 0 auto;
  padding: ${({ theme }) => theme.spacing.xl};
  background: ${({ theme }) => theme.gradients.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.lg};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const TituloHomeStl = styled.h1`
  font-size: ${({ theme }) => theme.typography.title.fontSize};
  font-weight: ${({ theme }) => theme.typography.title.fontWeight};
  line-height: ${({ theme }) => theme.typography.title.lineHeight};
  color: ${({ theme }) => theme.typography.title.color};
`;

const SubtituloHomeStl = styled.p`
  font-size: ${({ theme }) => theme.typography.subtitle.fontSize};
  color: ${({ theme }) => theme.typography.subtitle.color};
`;

const StatusBoxStl = styled.div`
  padding: ${({ theme }) => theme.spacing.md};
  background-color: ${({ theme }) => theme.colors.surfaceAlt};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  font-size: ${({ theme }) => theme.typography.body.fontSize};
`;

interface HealthResponse {
  ok: boolean;
  version: string;
}

export function Home() {
  const [backendStatus, setBackendStatus] = useState<string>('Verificando servidor...');

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => res.json() as Promise<HealthResponse>)
      .then((data) => {
        if (active) {
          setBackendStatus(
            data.ok ? `Backend online (v${data.version})` : 'Backend indisponível',
          );
        }
      })
      .catch(() => {
        if (active) {
          setBackendStatus('Backend offline');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <ContainerHomeStl>
      <TituloHomeStl>Estrutura Base</TituloHomeStl>
      <SubtituloHomeStl>Ambiente inicial configurado e pronto para desenvolvimento.</SubtituloHomeStl>
      <StatusBoxStl data-testid="backend-status">{backendStatus}</StatusBoxStl>
    </ContainerHomeStl>
  );
}
