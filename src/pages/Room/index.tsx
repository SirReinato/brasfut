import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import styled from 'styled-components';
import { MatchCanvas } from '../../components/MatchCanvas';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';
import type { AllowedDuration, TeamSide } from '../../shared/types';

const RoomContainerStl = styled.div`
  max-width: 1120px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
`;

const HeaderCardStl = styled.section`
  padding: ${({ theme }) => theme.spacing.lg};
  background: ${({ theme }) => theme.gradients.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.lg};
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
`;

const HeaderInfoStl = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const RoomTitleStl = styled.h2`
  font-size: 1.4rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const CodeBadgeStl = styled.span`
  font-family: monospace;
  font-size: 0.9rem;
  padding: 2px 10px;
  border-radius: ${({ theme }) => theme.borderRadius.sm};
  background-color: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.primary};
`;

const MetaTextStl = styled.p`
  font-size: ${({ theme }) => theme.typography.caption.fontSize};
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const HeaderActionsStl = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const SelectDuracaoStl = styled.select`
  padding: 8px 12px;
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
  padding: 10px 18px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`;

const BotaoSecundarioStl = styled.button`
  background: ${({ theme }) => theme.buttons.secondary.background};
  color: ${({ theme }) => theme.buttons.secondary.color};
  border: ${({ theme }) => theme.buttons.secondary.border};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  padding: 10px 16px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

const BotaoPerigoStl = styled.button`
  background: transparent;
  color: ${({ theme }) => theme.colors.danger};
  border: 1px solid ${({ theme }) => theme.colors.danger};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  padding: 10px 16px;
  font-weight: 600;
  cursor: pointer;
`;

const ErroBannerStl = styled.div`
  padding: 12px 16px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 1px solid ${({ theme }) => theme.colors.danger};
  background-color: rgba(239, 68, 68, 0.12);
  color: ${({ theme }) => theme.colors.danger};
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const DisconnectBannerStl = styled.div`
  padding: ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 1px solid #f59e0b;
  background-color: rgba(245, 158, 11, 0.12);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const SectionCardStl = styled.section`
  padding: ${({ theme }) => theme.spacing.lg};
  background: ${({ theme }) => theme.gradients.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.lg};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const SectionTitleStl = styled.h3`
  font-size: 1.1rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const GridColsStl = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: ${({ theme }) => theme.spacing.md};
`;

const ParticipantListStl = styled.ul`
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.xs};
`;

const ParticipantItemStl = styled.li`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  background-color: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const TeamSelectorRowStl = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const TeamButtonStl = styled.button<{ $team: TeamSide; $selected: boolean }>`
  padding: 12px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 2px solid
    ${({ $selected, theme }) => ($selected ? theme.colors.primary : theme.colors.border)};
  background-color: ${({ $team }) => ($team === 'blue' ? '#0b2545' : '#f8f9fa')};
  color: ${({ $team }) => ($team === 'blue' ? '#f8f9fa' : '#0b2545')};
  font-weight: 700;
  cursor: pointer;
`;

const TableStl = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;

  th,
  td {
    padding: 8px 10px;
    text-align: left;
    border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  }

  th {
    color: ${({ theme }) => theme.colors.textSecondary};
    font-weight: 600;
  }
`;

const TabsRowStl = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const TabButtonStl = styled.button<{ $active: boolean }>`
  padding: 8px 14px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 1px solid
    ${({ $active, theme }) => ($active ? theme.colors.primary : theme.colors.border)};
  background-color: ${({ $active, theme }) =>
    $active ? 'rgba(34, 197, 94, 0.14)' : theme.colors.background};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.primary : theme.colors.textPrimary};
  font-weight: 600;
  cursor: pointer;
`;

const WinnerBannerStl = styled.div`
  padding: ${({ theme }) => theme.spacing.lg};
  border-radius: ${({ theme }) => theme.borderRadius.lg};
  border: 1px solid ${({ theme }) => theme.colors.primary};
  background-color: rgba(34, 197, 94, 0.12);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
`;

export function Room() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { connected, roomState, lastError, sendMessage, clearError } = useSocket();
  const [spectatingMatchId, setSpectatingMatchId] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState<'standings' | 'spectate'>('standings');

  useEffect(() => {
    if (!connected || !code) return;
    if (!roomState || roomState.roomCode !== code) {
      sendMessage({ type: 'room:join', payload: { roomCode: code } });
    }
  }, [connected, code, roomState, sendMessage]);

  const handleLeave = () => {
    sendMessage({ type: 'room:leave' });
    navigate('/');
  };

  if (!roomState || (code && roomState.roomCode !== code)) {
    return (
      <RoomContainerStl>
        {lastError && (
          <ErroBannerStl>
            <span>{lastError}</span>
            <BotaoSecundarioStl type="button" onClick={clearError}>
              Fechar
            </BotaoSecundarioStl>
          </ErroBannerStl>
        )}
        <SectionCardStl>
          <SectionTitleStl>Conectando à sala {code}...</SectionTitleStl>
          <MetaTextStl>
            Aguardando sincronização via WebSocket. Se a sala não existir mais, volte ao lobby.
          </MetaTextStl>
          <div>
            <BotaoSecundarioStl type="button" onClick={() => navigate('/')}>
              Voltar ao Lobby
            </BotaoSecundarioStl>
          </div>
        </SectionCardStl>
      </RoomContainerStl>
    );
  }

  const isHost = user?.id === roomState.hostUserId;
  const meParticipant = roomState.participants.find((p) => p.userId === user?.id);
  const myMatch = roomState.activeMatches.find(
    (m) => m.blueUserId === user?.id || m.whiteUserId === user?.id,
  );
  const pausedMatches = roomState.activeMatches.filter((m) => m.phase === 'paused_disconnect');
  const activeSpectateMatch =
    roomState.activeMatches.find((m) => m.matchId === spectatingMatchId) ??
    roomState.activeMatches[0] ??
    null;

  const participantName = (userId: number) =>
    roomState.participants.find((p) => p.userId === userId)?.displayName ?? `Jogador #${userId}`;

  const winnerName =
    roomState.winnerUserId !== null
      ? roomState.standings.find((s) => s.userId === roomState.winnerUserId)?.displayName ??
        participantName(roomState.winnerUserId)
      : null;

  const handleStartSpectate = (matchId: string) => {
    setSpectatingMatchId(matchId);
    setViewTab('spectate');
    sendMessage({ type: 'room:spectate', payload: { matchId } });
  };

  const handleStopSpectate = () => {
    setViewTab('standings');
    sendMessage({ type: 'room:spectate', payload: { matchId: null } });
  };

  return (
    <RoomContainerStl>
      {lastError && (
        <ErroBannerStl>
          <span>{lastError}</span>
          <BotaoSecundarioStl type="button" onClick={clearError}>
            Fechar
          </BotaoSecundarioStl>
        </ErroBannerStl>
      )}

      <HeaderCardStl>
        <HeaderInfoStl>
          <RoomTitleStl>
            {roomState.name}
            <CodeBadgeStl>{roomState.roomCode}</CodeBadgeStl>
          </RoomTitleStl>
          <MetaTextStl>
            Modo:{' '}
            {roomState.mode === 'tournament'
              ? `Campeonato (Rodada ${roomState.currentRound}/${roomState.totalRounds || '?'})`
              : roomState.mode === 'solo'
                ? 'Solo'
                : '1v1 LAN'}{' '}
            · Jogadores: {roomState.participants.length}/5 · Duração: {roomState.durationMinutes} min · {roomState.officiated ? 'Com arbitragem' : 'Regras de rua'}
          </MetaTextStl>
        </HeaderInfoStl>

        <HeaderActionsStl>
          {isHost && roomState.status === 'waiting' && (
            <SelectDuracaoStl
              aria-label="Duração da sala"
              value={roomState.durationMinutes}
              onChange={(e) =>
                sendMessage({
                  type: 'room:set_duration',
                  payload: { durationMinutes: Number(e.target.value) as AllowedDuration },
                })
              }
            >
              <option value={5}>5 min</option>
              <option value={7}>7 min</option>
              <option value={10}>10 min</option>
            </SelectDuracaoStl>
          )}

          {isHost && roomState.status === 'waiting' && (
            <BotaoPrimarioStl
              type="button"
              disabled={roomState.participants.length < 2}
              onClick={() => sendMessage({ type: 'room:start' })}
            >
              {roomState.participants.length >= 3 ? 'Iniciar Campeonato' : 'Iniciar Partida'}
            </BotaoPrimarioStl>
          )}

          <BotaoPerigoStl type="button" onClick={handleLeave}>
            Sair da Sala
          </BotaoPerigoStl>
        </HeaderActionsStl>
      </HeaderCardStl>

      {isHost &&
        pausedMatches.map((pm) => (
          <DisconnectBannerStl key={pm.matchId}>
            <span>
              Partida <strong>{pm.blueDisplayName} x {pm.whiteDisplayName}</strong> pausada por
              desconexão. Decisão do anfitrião:
            </span>
            <HeaderActionsStl>
              <BotaoSecundarioStl
                type="button"
                onClick={() =>
                  sendMessage({
                    type: 'match:host_disconnect_decision',
                    payload: { matchId: pm.matchId, action: 'wait' },
                  })
                }
              >
                Aguardar
              </BotaoSecundarioStl>
              <BotaoSecundarioStl
                type="button"
                onClick={() =>
                  sendMessage({
                    type: 'match:host_disconnect_decision',
                    payload: { matchId: pm.matchId, action: 'restart' },
                  })
                }
              >
                Reiniciar
              </BotaoSecundarioStl>
              <BotaoPerigoStl
                type="button"
                onClick={() =>
                  sendMessage({
                    type: 'match:host_disconnect_decision',
                    payload: { matchId: pm.matchId, action: 'forfeit_wo' },
                  })
                }
              >
                Aplicar W.O.
              </BotaoPerigoStl>
            </HeaderActionsStl>
          </DisconnectBannerStl>
        ))}

      {roomState.status === 'waiting' && (
        <GridColsStl>
          <SectionCardStl>
            <SectionTitleStl>Participantes ({roomState.participants.length}/5)</SectionTitleStl>
            <ParticipantListStl>
              {roomState.participants.map((p) => (
                <ParticipantItemStl key={p.userId}>
                  <span>
                    {p.displayName} {p.userId === roomState.hostUserId ? '(Anfitrião)' : ''}
                  </span>
                  <MetaTextStl>
                    {p.preferredTeam === 'blue'
                      ? 'Azul'
                      : p.preferredTeam === 'white'
                        ? 'Branco'
                        : 'Sem time'}{' '}
                    · {p.connected ? 'Online' : 'Offline'}
                  </MetaTextStl>
                </ParticipantItemStl>
              ))}
            </ParticipantListStl>
          </SectionCardStl>

          <SectionCardStl>
            <SectionTitleStl>Configuração da Sala</SectionTitleStl>
            {roomState.participants.length <= 2 ? (
              <>
                <MetaTextStl>
                  Com 2 jogadores, a sala inicia uma partida 1v1. Escolha seu uniforme preferido:
                </MetaTextStl>
                <TeamSelectorRowStl>
                  <TeamButtonStl
                    type="button"
                    $team="blue"
                    $selected={meParticipant?.preferredTeam === 'blue'}
                    onClick={() => sendMessage({ type: 'room:select_team', payload: { team: 'blue' } })}
                  >
                    Azul Escuro (#0b2545)
                  </TeamButtonStl>
                  <TeamButtonStl
                    type="button"
                    $team="white"
                    $selected={meParticipant?.preferredTeam === 'white'}
                    onClick={() => sendMessage({ type: 'room:select_team', payload: { team: 'white' } })}
                  >
                    Branco (#f8f9fa)
                  </TeamButtonStl>
                </TeamSelectorRowStl>
              </>
            ) : (
              <MetaTextStl>
                Com {roomState.participants.length} jogadores, o servidor gerará um campeonato
                todos-contra-todos (pontos corridos) com partidas paralelas em 60Hz e final entre os
                2 melhores se necessário.
              </MetaTextStl>
            )}
          </SectionCardStl>
        </GridColsStl>
      )}

      {roomState.status === 'in_progress' && myMatch && (
        <MatchCanvas
          matchId={myMatch.matchId}
          blueLabel={myMatch.blueDisplayName}
          whiteLabel={myMatch.whiteDisplayName}
          controlledTeam={myMatch.blueUserId === user?.id ? 'blue' : 'white'}
          isSpectator={false}
          isHost={isHost}
        />
      )}

      {roomState.status === 'in_progress' && !myMatch && (
        <SectionCardStl>
          <TabsRowStl>
            <TabButtonStl
              type="button"
              $active={viewTab === 'standings'}
              onClick={handleStopSpectate}
            >
              Tabela & Jogos
            </TabButtonStl>
            {roomState.activeMatches.map((m) => (
              <TabButtonStl
                key={m.matchId}
                type="button"
                $active={viewTab === 'spectate' && activeSpectateMatch?.matchId === m.matchId}
                onClick={() => handleStartSpectate(m.matchId)}
              >
                Assistir: {m.blueDisplayName} {m.scoreBlue}x{m.scoreWhite} {m.whiteDisplayName}
              </TabButtonStl>
            ))}
          </TabsRowStl>

          {viewTab === 'spectate' && activeSpectateMatch ? (
            <MatchCanvas
              matchId={activeSpectateMatch.matchId}
              blueLabel={activeSpectateMatch.blueDisplayName}
              whiteLabel={activeSpectateMatch.whiteDisplayName}
              controlledTeam={null}
              isSpectator
              isHost={isHost}
            />
          ) : (
            <MetaTextStl>
              Você está aguardando a próxima rodada ou pode assistir às partidas em andamento acima.
            </MetaTextStl>
          )}
        </SectionCardStl>
      )}

      {roomState.status === 'completed' && (
        <WinnerBannerStl>
          <div>
            <SectionTitleStl>
              {winnerName ? `Campeão: ${winnerName}` : 'Sala finalizada'}
            </SectionTitleStl>
            <MetaTextStl>Todos os resultados oficiais foram gravados no histórico.</MetaTextStl>
          </div>
          <BotaoPrimarioStl type="button" onClick={handleLeave}>
            Voltar ao Lobby
          </BotaoPrimarioStl>
        </WinnerBannerStl>
      )}

      {(roomState.standings.length > 0 || roomState.fixtures.length > 0) && (
        <GridColsStl>
          {roomState.standings.length > 0 && (
            <SectionCardStl>
              <SectionTitleStl>Classificação</SectionTitleStl>
              <TableStl>
                <thead>
                  <tr>
                    <th>Jogador</th>
                    <th>J</th>
                    <th>V</th>
                    <th>E</th>
                    <th>D</th>
                    <th>SG</th>
                    <th>Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {roomState.standings.map((s) => (
                    <tr key={s.userId}>
                      <td>{s.displayName}</td>
                      <td>{s.played}</td>
                      <td>{s.wins}</td>
                      <td>{s.draws}</td>
                      <td>{s.losses}</td>
                      <td>{s.goalDifference}</td>
                      <td>{s.points}</td>
                    </tr>
                  ))}
                </tbody>
              </TableStl>
            </SectionCardStl>
          )}

          {roomState.fixtures.length > 0 && (
            <SectionCardStl>
              <SectionTitleStl>Confrontos</SectionTitleStl>
              <TableStl>
                <thead>
                  <tr>
                    <th>Rodada</th>
                    <th>Confronto</th>
                    <th>Placar</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {roomState.fixtures.map((f) => (
                    <tr key={f.matchId}>
                      <td>R{f.roundNumber}</td>
                      <td>
                        {participantName(f.blueUserId)} x {participantName(f.whiteUserId)}
                      </td>
                      <td>
                        {f.blueScore ?? '-'} x {f.whiteScore ?? '-'}
                      </td>
                      <td>{f.isForfeit ? 'W.O.' : f.status}</td>
                    </tr>
                  ))}
                </tbody>
              </TableStl>
            </SectionCardStl>
          )}
        </GridColsStl>
      )}
    </RoomContainerStl>
  );
}
