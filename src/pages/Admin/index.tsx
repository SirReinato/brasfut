import { useCallback, useEffect, useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { ApiError, api } from '../../services/api';
import type { UserPublic, UserRole } from '../../shared/types';

type AdminUserRow = UserPublic & { createdAt?: string };

const AdminContainerStl = styled.div`
  max-width: 1040px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
`;

const CardAdminStl = styled.section`
  padding: ${({ theme }) => theme.spacing.lg};
  background: ${({ theme }) => theme.gradients.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.lg};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const TitleStl = styled.h2`
  font-size: 1.3rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const FormGridStl = styled.form`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: ${({ theme }) => theme.spacing.sm};
  align-items: end;
`;

const FieldGroupStl = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const LabelStl = styled.label`
  font-size: ${({ theme }) => theme.typography.caption.fontSize};
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const InputStl = styled.input`
  padding: 9px 12px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const SelectStl = styled.select`
  padding: 9px 12px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const BotaoPrimarioStl = styled.button`
  background: ${({ theme }) => theme.buttons.primary.background};
  color: ${({ theme }) => theme.buttons.primary.color};
  border: ${({ theme }) => theme.buttons.primary.border};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  padding: 10px 16px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const BotaoSecundarioStl = styled.button`
  background: ${({ theme }) => theme.buttons.secondary.background};
  color: ${({ theme }) => theme.buttons.secondary.color};
  border: ${({ theme }) => theme.buttons.secondary.border};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  padding: 6px 12px;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
`;

const FeedbackStl = styled.p<{ $error?: boolean }>`
  padding: 10px 14px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 1px solid
    ${({ $error, theme }) => ($error ? theme.colors.danger : theme.colors.primary)};
  color: ${({ $error, theme }) => ($error ? theme.colors.danger : theme.colors.primary)};
  background-color: ${({ $error }) =>
    $error ? 'rgba(239, 68, 68, 0.1)' : 'rgba(34, 197, 94, 0.1)'};
`;

const TableWrapperStl = styled.div`
  overflow-x: auto;
`;

const TableStl = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 0.92rem;

  th,
  td {
    padding: 10px 12px;
    text-align: left;
    border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  }

  th {
    color: ${({ theme }) => theme.colors.textSecondary};
    font-weight: 600;
  }
`;

const StatusBadgeStl = styled.span<{ $active: boolean }>`
  padding: 3px 8px;
  border-radius: ${({ theme }) => theme.borderRadius.sm};
  font-size: 0.8rem;
  font-weight: 700;
  color: ${({ $active, theme }) => ($active ? theme.colors.primary : theme.colors.danger)};
  border: 1px solid ${({ $active, theme }) => ($active ? theme.colors.primary : theme.colors.danger)};
`;

const ActionsRowStl = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
`;

const ResetInputStl = styled.input`
  width: 130px;
  padding: 6px 8px;
  border-radius: ${({ theme }) => theme.borderRadius.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.85rem;
`;

export function Admin() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('player');
  const [submitting, setSubmitting] = useState(false);

  const [resetPasswords, setResetPasswords] = useState<Record<number, string>>({});

  const fetchUsers = useCallback(async () => {
    try {
      const res = await api.listUsers();
      setUsers(res.users);
    } catch (err) {
      setFeedback({
        text: err instanceof ApiError ? err.message : 'Erro ao listar usuários.',
        error: true,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !displayName.trim() || !password) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.createUser({
        username: username.trim(),
        displayName: displayName.trim(),
        password,
        role,
      });
      setUsers((prev) => [...prev, res.user]);
      setUsername('');
      setDisplayName('');
      setPassword('');
      setRole('player');
      setFeedback({ text: `Usuário "${res.user.username}" criado com sucesso.` });
    } catch (err) {
      setFeedback({
        text: err instanceof ApiError ? err.message : 'Erro ao criar usuário.',
        error: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (userRecord: AdminUserRow) => {
    setFeedback(null);
    try {
      const nextActive = !userRecord.isActive;
      await api.setUserStatus(userRecord.id, nextActive);
      setUsers((prev) =>
        prev.map((u) => (u.id === userRecord.id ? { ...u, isActive: nextActive } : u)),
      );
      setFeedback({
        text: `Usuário "${userRecord.username}" ${nextActive ? 'ativado' : 'desativado'}.`,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof ApiError ? err.message : 'Erro ao atualizar status.',
        error: true,
      });
    }
  };

  const handleResetPassword = async (userRecord: AdminUserRow) => {
    const newPass = resetPasswords[userRecord.id] ?? '';
    if (newPass.length < 4) {
      setFeedback({ text: 'A nova senha deve ter ao menos 4 caracteres.', error: true });
      return;
    }
    setFeedback(null);
    try {
      await api.resetPassword(userRecord.id, newPass);
      setResetPasswords((prev) => ({ ...prev, [userRecord.id]: '' }));
      setFeedback({ text: `Senha de "${userRecord.username}" redefinida com sucesso.` });
    } catch (err) {
      setFeedback({
        text: err instanceof ApiError ? err.message : 'Erro ao redefinir senha.',
        error: true,
      });
    }
  };

  return (
    <AdminContainerStl>
      {feedback && <FeedbackStl $error={feedback.error}>{feedback.text}</FeedbackStl>}

      <CardAdminStl>
        <TitleStl>Cadastrar Novo Usuário</TitleStl>
        <FormGridStl onSubmit={handleCreateUser}>
          <FieldGroupStl>
            <LabelStl htmlFor="admin-username">Usuário</LabelStl>
            <InputStl
              id="admin-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ex: jogador2"
              required
            />
          </FieldGroupStl>

          <FieldGroupStl>
            <LabelStl htmlFor="admin-displayname">Nome de exibição</LabelStl>
            <InputStl
              id="admin-displayname"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="ex: Jogador 2"
              required
            />
          </FieldGroupStl>

          <FieldGroupStl>
            <LabelStl htmlFor="admin-password">Senha</LabelStl>
            <InputStl
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="mín. 4 caracteres"
              required
            />
          </FieldGroupStl>

          <FieldGroupStl>
            <LabelStl htmlFor="admin-role">Perfil</LabelStl>
            <SelectStl
              id="admin-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              <option value="player">Jogador</option>
              <option value="admin">Administrador</option>
            </SelectStl>
          </FieldGroupStl>

          <BotaoPrimarioStl type="submit" disabled={submitting}>
            {submitting ? 'Criando...' : 'Criar Usuário'}
          </BotaoPrimarioStl>
        </FormGridStl>
      </CardAdminStl>

      <CardAdminStl>
        <TitleStl>Usuários Cadastrados</TitleStl>
        {loading ? (
          <p>Carregando usuários...</p>
        ) : (
          <TableWrapperStl>
            <TableStl>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Usuário</th>
                  <th>Nome</th>
                  <th>Perfil</th>
                  <th>Status</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.id}</td>
                    <td>{u.username}</td>
                    <td>{u.displayName}</td>
                    <td>{u.role}</td>
                    <td>
                      <StatusBadgeStl $active={Boolean(u.isActive)}>
                        {u.isActive ? 'Ativo' : 'Inativo'}
                      </StatusBadgeStl>
                    </td>
                    <td>
                      <ActionsRowStl>
                        <BotaoSecundarioStl type="button" onClick={() => handleToggleStatus(u)}>
                          {u.isActive ? 'Desativar' : 'Ativar'}
                        </BotaoSecundarioStl>
                        <ResetInputStl
                          type="password"
                          aria-label={`Nova senha para ${u.username}`}
                          placeholder="Nova senha"
                          value={resetPasswords[u.id] ?? ''}
                          onChange={(e) =>
                            setResetPasswords((prev) => ({ ...prev, [u.id]: e.target.value }))
                          }
                        />
                        <BotaoSecundarioStl type="button" onClick={() => handleResetPassword(u)}>
                          Resetar Senha
                        </BotaoSecundarioStl>
                      </ActionsRowStl>
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableStl>
          </TableWrapperStl>
        )}
      </CardAdminStl>
    </AdminContainerStl>
  );
}
