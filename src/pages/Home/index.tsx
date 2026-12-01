import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useSocket } from '../../hooks/useSocket';
import type { AllowedDuration } from '../../shared/types';

const LobbyGridStl = styled.div`
  max-width: 1040px;
  width: 100%;
  margin: 0 auto;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: ${({ theme }) => theme.spacing.lg};
`;

const CardLobbyStl = styled.section`
  padding: ${({ theme }) => theme.spacing.xl};
  background: ${({ theme }) => theme.gradients.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.lg};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const CardTituloStl = styled.h2`
  font-size: 1.35rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const CardDescStl = styled.p`
  font-size: ${({ theme }) => theme.typography.body.fontSize};
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const FormSalaStl = styled.form`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const InputSalaStl = styled.input`
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const SelectDuracaoStl = styled.select`
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const BotaoPrimarioStl = styled.button`
  background: ${({ theme }) => theme.buttons.primary.background};
  color: ${({ theme }) => theme.buttons.primary.color};
  border: ${({ theme }) => theme.buttons.primary.border};
  padding: ${({ theme }) => theme.buttons.primary.padding};
  border-radius: ${({ theme }) => theme.buttons.primary.borderRadius};
  font-weight: 600;
  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.buttons.primary.hoverBackground};
  }
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const BotaoSecundarioStl = styled.button`
  background: ${({ theme }) => theme.buttons.secondary.background};
  color: ${({ theme }) => theme.buttons.secondary.color};
  border: ${({ theme }) => theme.buttons.secondary.border};
  padding: 6px 14px;
  border-radius: ${({ theme }) => theme.buttons.secondary.borderRadius};
  font-weight: 600;
  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.buttons.secondary.hoverBackground};
  }
`;

const ListaSalasStl = styled.div`
  grid-column: 1 / -1;
  padding: ${({ theme }) => theme.spacing.xl};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.lg};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const SalaItemStl = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => theme.spacing.md};
  background-color: ${({ theme }) => theme.colors.surfaceAlt};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.md};
`;

const ErroBoxStl = styled.div`
  grid-column: 1 / -1;
  padding: ${({ theme }) => theme.spacing.md};
  background-color: rgba(218, 54, 51, 0.15);
  border: 1px solid ${({ theme }) => theme.colors.danger};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  color: #ff7b72;
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

export function Home() {
  const { connected, lobbyRooms, roomState, lastError, sendMessage, clearError } = useSocket();
  const navigate = useNavigate();
  const [roomName, setRoomName] = useState('');
  const [duration, setDuration] = useState<AllowedDuration>(5);
  const [officiated, setOfficiated] = useState(false);

  useEffect(() => {
    if (roomState && !roomState.solo) {
      navigate(`/sala/${roomState.roomCode}`);
    }
  }, [navigate, roomState]);

  const handleCreateRoom = (e: FormEvent) => {
    e.preventDefault();
    clearError();
    sendMessage({
      type: 'room:create',
      payload: {
        name: roomName.trim() || 'Sala LAN',
        durationMinutes: duration,
        officiated,
        solo: false,
      },
    });
  };

  return (
    <LobbyGridStl>
      {lastError && (
        <ErroBoxStl role="alert">
          <span>{lastError}</span>
          <BotaoSecundarioStl type="button" onClick={clearError}>
            Fechar
          </BotaoSecundarioStl>
        </ErroBoxStl>
      )}

      <CardLobbyStl>
        <CardTituloStl>Modo Solo (5x5 vs. Bot)</CardTituloStl>
        <CardDescStl>
          Jogue uma partida 5x5 contra a IA no campo de rua (paredão lateral + escanteio). Recordes
          Solo ficam separados do PvP.
        </CardDescStl>
        <BotaoPrimarioStl type="button" onClick={() => navigate('/solo')}>
          Jogar Solo
        </BotaoPrimarioStl>
      </CardLobbyStl>

      <CardLobbyStl>
        <CardTituloStl>Criar Sala LAN (Até 5 Jogadores)</CardTituloStl>
        <CardDescStl>
          2 jogadores = 1v1 direto. 3 a 5 jogadores = campeonato todos contra todos com rodadas
          paralelas.
        </CardDescStl>
        <FormSalaStl onSubmit={handleCreateRoom}>
          <InputSalaStl
            placeholder="Nome da sala (opcional)"
            maxLength={32}
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
          />
          <SelectDuracaoStl
            aria-label="Duração da partida"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value) as AllowedDuration)}
          >
            <option value={5}>5 minutos (2 tempos)</option>
            <option value={7}>7 minutos (2 tempos)</option>
            <option value={10}>10 minutos (2 tempos)</option>
          </SelectDuracaoStl>
          <SelectDuracaoStl aria-label="Regulamento" value={officiated ? 'officiated' : 'street'} onChange={(e) => setOfficiated(e.target.value === 'officiated')}>
            <option value="street">Regras de rua</option>
            <option value="officiated">Com arbitragem</option>
          </SelectDuracaoStl>
          <BotaoPrimarioStl type="submit" disabled={!connected}>
            Criar Sala LAN
          </BotaoPrimarioStl>
        </FormSalaStl>
      </CardLobbyStl>

      <ListaSalasStl>
        <CardTituloStl>Salas Abertas na Rede ({lobbyRooms.length})</CardTituloStl>
        {lobbyRooms.length === 0 ? (
          <CardDescStl>Nenhuma sala LAN aberta no momento. Crie uma acima!</CardDescStl>
        ) : (
          lobbyRooms.map((room) => (
            <SalaItemStl key={room.roomCode}>
              <div>
                <strong>{room.name}</strong> ({room.roomCode}) · Host: {room.hostDisplayName} ·{' '}
                {room.playerCount}/{room.maxPlayers} jogadores · {room.durationMinutes} min ·{' '}
                {room.officiated ? 'Com arbitragem' : 'Regras de rua'} ·{' '}
                {room.status === 'waiting' ? 'Aguardando' : 'Em andamento'}
              </div>
              <BotaoSecundarioStl
                type="button"
                disabled={room.status !== 'waiting' || room.playerCount >= room.maxPlayers}
                onClick={() =>
                  sendMessage({ type: 'room:join', payload: { roomCode: room.roomCode } })
                }
              >
                Entrar
              </BotaoSecundarioStl>
            </SalaItemStl>
          ))
        )}
      </ListaSalasStl>
    </LobbyGridStl>
  );
}
