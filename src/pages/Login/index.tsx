import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../services/api';

const LoginWrapperStl = styled.div`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: ${({ theme }) => theme.spacing.lg};
  background-color: ${({ theme }) => theme.colors.background};
`;

const LoginCardStl = styled.form`
  width: 100%;
  max-width: 400px;
  padding: ${({ theme }) => theme.spacing.xl};
  background: ${({ theme }) => theme.gradients.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.lg};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const LoginTituloStl = styled.h1`
  font-size: ${({ theme }) => theme.typography.title.fontSize};
  font-weight: ${({ theme }) => theme.typography.title.fontWeight};
  color: ${({ theme }) => theme.typography.title.color};
`;

const LoginSubtituloStl = styled.p`
  font-size: ${({ theme }) => theme.typography.caption.fontSize};
  color: ${({ theme }) => theme.typography.caption.color};
`;

const CampoGrupoStl = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.xs};
`;

const LabelCampoStl = styled.label`
  font-size: ${({ theme }) => theme.typography.caption.fontSize};
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const InputTextoStl = styled.input`
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.typography.body.fontSize};
`;

const ErroBannerStl = styled.div`
  padding: ${({ theme }) => theme.spacing.sm};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  background-color: rgba(218, 54, 51, 0.15);
  border: 1px solid ${({ theme }) => theme.colors.danger};
  color: #ff7b72;
  font-size: ${({ theme }) => theme.typography.caption.fontSize};
`;

const BotaoEntrarStl = styled.button`
  background-color: ${({ theme }) => theme.buttons.primary.background};
  color: ${({ theme }) => theme.buttons.primary.color};
  border: ${({ theme }) => theme.buttons.primary.border};
  padding: ${({ theme }) => theme.buttons.primary.padding};
  border-radius: ${({ theme }) => theme.buttons.primary.borderRadius};
  font-weight: 600;
  &:hover:not(:disabled) {
    background-color: ${({ theme }) => theme.buttons.primary.hoverBackground};
  }
  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

export function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Preencha usuário e senha.');
      return;
    }

    setSubmitting(true);
    try {
      await login(username.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Falha ao autenticar.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <LoginWrapperStl>
      <LoginCardStl onSubmit={handleSubmit}>
        <LoginTituloStl>Brasfut</LoginTituloStl>
        <LoginSubtituloStl>Acesse com a conta criada pelo administrador.</LoginSubtituloStl>
        {error && <ErroBannerStl role="alert">{error}</ErroBannerStl>}
        <CampoGrupoStl>
          <LabelCampoStl htmlFor="login-username">Usuário</LabelCampoStl>
          <InputTextoStl
            id="login-username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
          />
        </CampoGrupoStl>
        <CampoGrupoStl>
          <LabelCampoStl htmlFor="login-password">Senha</LabelCampoStl>
          <InputTextoStl
            id="login-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </CampoGrupoStl>
        <BotaoEntrarStl type="submit" disabled={submitting}>
          {submitting ? 'Entrando...' : 'Entrar'}
        </BotaoEntrarStl>
      </LoginCardStl>
    </LoginWrapperStl>
  );
}
