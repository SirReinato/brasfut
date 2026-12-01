import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { MatchCanvas } from '../../components/MatchCanvas';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';
import type { AllowedDuration, TeamSide } from '../../shared/types';

const SoloWrapperStl = styled.div`
  max-width: 1040px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
`;

const SetupCardStl = styled.section`
  max-width: 560px;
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

const TituloSoloStl = styled.h1`
  font-size: 1.6rem;
  font-weight: 700;
`;

const OpcoesGrupoStl = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const BotaoTimeStl = styled.button<{ $selected: boolean; $team: TeamSide }>`
  flex: 1;
  padding: 12px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 2px solid ${({ $selected }) => ($selected ? '#58a6ff' : '#30363d')};
  background-color: ${({ $team }) => ($team === 'blue' ? '#0b2545' : '#f8f9fa')};
  color: ${({ $team }) => ($team === 'blue' ? '#f8f9fa' : '#0b2545')};
  font-weight: 700;
`;

const SelectSoloStl = styled.select`
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const BotaoIniciarStl = styled.button`
  background: ${({ theme }) => theme.buttons.primary.background};
  color: ${({ theme }) => theme.buttons.primary.color};
  border: ${({ theme }) => theme.buttons.primary.border};
  padding: ${({ theme }) => theme.buttons.primary.padding};
  border-radius: ${({ theme }) => theme.buttons.primary.borderRadius};
  font-weight: 600;
  cursor: pointer;
`;

const ControlesBoxStl = styled.div`
  padding: ${({ theme }) => theme.spacing.md};
  background-color: ${({ theme }) => theme.colors.surfaceAlt};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  font-size: 0.85rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  line-height: 1.6;
`;

export function Solo() {
  const { user } = useAuth();
  const { connected, roomState, sendMessage } = useSocket();
  const navigate = useNavigate();
  const [team, setTeam] = useState<TeamSide>('blue');
  const [duration, setDuration] = useState<AllowedDuration>(5);
  const [officiated, setOfficiated] = useState(false);

  useEffect(() => {
    return () => {
      sendMessage({ type: 'room:leave' });
    };
  }, [sendMessage]);

  const activeSoloMatch = roomState?.solo ? roomState.activeMatches[0] : null;

  const handleStartSolo = () => {
    sendMessage({
      type: 'room:create',
      payload: {
        name: `Solo - ${user?.displayName ?? 'Jogador'}`,
        durationMinutes: duration,
        officiated,
        solo: true,
        team,
      },
    });
  };

  const handleBackToLobby = () => {
    sendMessage({ type: 'room:leave' });
    navigate('/');
  };

  if (activeSoloMatch) {
    return (
      <SoloWrapperStl>
        <MatchCanvas
          matchId={activeSoloMatch.matchId}
          blueLabel={activeSoloMatch.blueDisplayName}
          whiteLabel={activeSoloMatch.whiteDisplayName}
          controlledTeam={team}
          isSpectator={false}
          isHost={true}
        />
        <OpcoesGrupoStl>
          <BotaoIniciarStl type="button" onClick={handleBackToLobby}>
            Encerrar e Voltar ao Lobby
          </BotaoIniciarStl>
        </OpcoesGrupoStl>
      </SoloWrapperStl>
    );
  }

  return (
    <SoloWrapperStl>
      <SetupCardStl>
        <TituloSoloStl>Partida Solo 5x5 vs. Bot</TituloSoloStl>
        <div>Escolha seu time:</div>
        <OpcoesGrupoStl>
          <BotaoTimeStl
            type="button"
            $team="blue"
            $selected={team === 'blue'}
            onClick={() => setTeam('blue')}
          >
            Azul Escuro
          </BotaoTimeStl>
          <BotaoTimeStl
            type="button"
            $team="white"
            $selected={team === 'white'}
            onClick={() => setTeam('white')}
          >
            Branco
          </BotaoTimeStl>
        </OpcoesGrupoStl>

        <SelectSoloStl
          aria-label="Duração Solo"
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value) as AllowedDuration)}
        >
          <option value={5}>5 minutos (2 tempos)</option>
          <option value={7}>7 minutos (2 tempos)</option>
          <option value={10}>10 minutos (2 tempos)</option>
        </SelectSoloStl>

        <SelectSoloStl aria-label="Regulamento" value={officiated ? 'officiated' : 'street'} onChange={(e) => setOfficiated(e.target.value === 'officiated')}>
          <option value="street">Regras de rua</option>
          <option value="officiated">Com arbitragem</option>
        </SelectSoloStl>
        <BotaoIniciarStl type="button" disabled={!connected} onClick={handleStartSolo}>
          Iniciar Partida Solo
        </BotaoIniciarStl>

        <ControlesBoxStl>
          <strong>Controles (Teclado):</strong>
          <br />
          Mover: <code>W A S D</code> ou <code>Setas</code> · Passe (segurar p/ força): <code>J</code> ou{' '}
          <code>Z</code> · Trocar Jogador (sem bola): <code>Q</code>, <code>Tab</code> ou{' '}
          <code>J</code> · Chute (segurar p/ força): <code>K</code> ou <code>X</code>
          <br />
          Lançamento/Carrinho: <code>L</code> ou <code>C</code> · Corrida: <code>E</code>, <code>Shift</code> ou{' '}
          <code>Espaço</code> · Pausa (bola parada): <code>P</code> ou <code>Esc</code>
          <br />
          Chute colocado: chute + <code>R</code> · Super Cancel: corrida + <code>R</code> · Corte seco: chute + passe
          <br />
          Sem a bola, segure passe para conter e chute para chamar o segundo marcador.
        </ControlesBoxStl>
      </SetupCardStl>
    </SoloWrapperStl>
  );
}
