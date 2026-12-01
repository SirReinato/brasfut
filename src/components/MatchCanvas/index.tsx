import { useCallback, useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { PitchRenderer } from '../../game/PitchRenderer';
import { AthleteSprites } from '../../game/AthleteSprites';
import { SoundEffects } from '../../game/SoundEffects';
import { useKeyboardControls } from '../../hooks/useKeyboardControls';
import { useSocket } from '../../hooks/useSocket';
import { PITCH_HEIGHT, PITCH_WIDTH } from '../../shared/constants';
import type { BallContactEvent, MatchInput, MatchPhase, MatchSnapshot, TeamSide } from '../../shared/types';

const ContainerCanvasStl = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  width: 100%;
`;

const HudPlacarStl = styled.div`
  width: 100%;
  max-width: 1040px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing.sm} ${theme.spacing.lg}`};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.md};
`;

const TimePlacarStl = styled.div<{ $team: TeamSide }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  font-weight: 700;
  color: ${({ $team }) => ($team === 'blue' ? '#58a6ff' : '#f8f9fa')};
`;

const CentroRelogioStl = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  font-weight: 700;
  font-size: 1.1rem;
`;

const AvisoPausaStl = styled.span`
  font-size: 0.75rem;
  color: #ffd60a;
`;

const CanvasElementStl = styled.canvas`
  width: 100%;
  max-width: 1040px;
  aspect-ratio: ${PITCH_WIDTH} / ${PITCH_HEIGHT};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 2px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.pitchGreen};
  display: block;
`;

const CondicaoStl = styled.details`
  width: 100%;
  max-width: 1040px;
  font-size: 0.85rem;
  summary { cursor: pointer; }
  p { margin: 0.25rem 0; }
`;

const CONDITION_ARROWS = ['↓', '↘', '→', '↗', '↑'];

const AcoesPartidaStl = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
  flex-wrap: wrap;
`;

const BotaoHudStl = styled.button`
  background-color: ${({ theme }) => theme.buttons.secondary.background};
  color: ${({ theme }) => theme.buttons.secondary.color};
  border: ${({ theme }) => theme.buttons.secondary.border};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  padding: 6px 14px;
  font-size: 0.85rem;
  &:hover {
    background-color: ${({ theme }) => theme.buttons.secondary.hoverBackground};
  }
`;

interface MatchCanvasProps {
  matchId: string;
  blueLabel: string;
  whiteLabel: string;
  controlledTeam: TeamSide | null;
  isSpectator: boolean;
  isHost: boolean;
}

interface HudState {
  scoreBlue: number;
  scoreWhite: number;
  clockSeconds: number;
  half: 1 | 2;
  phase: MatchPhase;
  pauseQueued: boolean;
}

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function MatchCanvas({
  matchId,
  blueLabel,
  whiteLabel,
  controlledTeam,
  isSpectator,
  isHost,
}: MatchCanvasProps) {
  const { connected, latestSnapshotsRef, contactsByMatchRef, sendMessage } = useSocket();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chargeRef = useRef(0);
  const soundRef = useRef<SoundEffects | null>(null);
  type Lineup = Array<Pick<MatchSnapshot['athletes'][number], 'id' | 'team' | 'role' | 'profile'>>;
  const [lineup, setLineup] = useState<Lineup>([]);

  const [hud, setHud] = useState<HudState>({
    scoreBlue: 0,
    scoreWhite: 0,
    clockSeconds: 0,
    half: 1,
    phase: 'kickoff',
    pauseQueued: false,
  });

  const handleInputChange = useCallback(
    (input: MatchInput) => {
      soundRef.current?.unlock();
      sendMessage({ type: 'match:input', payload: { matchId, input } });
    },
    [matchId, sendMessage],
  );

  const handlePauseToggle = useCallback(() => {
    sendMessage({ type: 'match:request_pause', payload: { matchId } });
  }, [matchId, sendMessage]);

  const handleChargeChange = useCallback((charge: number) => {
    chargeRef.current = charge;
  }, []);

  useKeyboardControls({
    active: connected && !isSpectator && hud.phase !== 'finished',
    paused: hud.phase === 'paused_disconnect' || hud.phase === 'paused_dead_ball',
    onInputChange: handleInputChange,
    onPauseToggle: handlePauseToggle,
    onChargeChange: handleChargeChange,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new PitchRenderer(canvas, new AthleteSprites());
    soundRef.current = new SoundEffects();
    const playContact = (event: BallContactEvent) => soundRef.current?.playContact(event.kind);
    const unlockSound = () => soundRef.current?.unlock();
    window.addEventListener('pointerdown', unlockSound);
    window.addEventListener('keydown', unlockSound);

    let rafId = 0;
    let lineupRead = false;
    let lastHudSync = 0;
    let prevPhase: MatchPhase | null = null;

    const loop = (now: number) => {
      const snapshot = latestSnapshotsRef.current.get(matchId);
      if (snapshot) {
        if (!lineupRead) {
          lineupRead = true;
          setLineup(snapshot.athletes.map(({ id, team, role, profile }) => ({ id, team, role, profile })));
        }
        const contacts = contactsByMatchRef.current.get(matchId);
        contactsByMatchRef.current.delete(matchId);
        renderer.pushSnapshot(snapshot, contacts);

        const phaseChanged = snapshot.phase !== prevPhase;
        if (phaseChanged) {
          if (snapshot.phase === 'goal_celebration') {
            soundRef.current?.playGoalHorn();
          } else if (
            snapshot.phase === 'halftime' || snapshot.phase === 'free_kick' ||
            snapshot.phase === 'finished' ||
            (prevPhase === 'kickoff' && snapshot.phase === 'playing')
          ) {
            soundRef.current?.playWhistle();
          }
          prevPhase = snapshot.phase;
        }

        if (phaseChanged || now - lastHudSync >= 250) {
          lastHudSync = now;
          setHud((old) => {
            const pauseQueued = snapshot.pauseRequestedBy !== null;
            if (
              old.scoreBlue === snapshot.scoreBlue &&
              old.scoreWhite === snapshot.scoreWhite &&
              old.clockSeconds === snapshot.clockSeconds &&
              old.half === snapshot.half &&
              old.phase === snapshot.phase &&
              old.pauseQueued === pauseQueued
            ) {
              return old;
            }
            return {
              scoreBlue: snapshot.scoreBlue,
              scoreWhite: snapshot.scoreWhite,
              clockSeconds: snapshot.clockSeconds,
              half: snapshot.half,
              phase: snapshot.phase,
              pauseQueued,
            };
          });
        }
      }

      renderer.render(chargeRef.current, controlledTeam, playContact);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('keydown', unlockSound);
      soundRef.current?.dispose();
      soundRef.current = null;
    };
  }, [controlledTeam, contactsByMatchRef, latestSnapshotsRef, matchId]);

  return (
    <ContainerCanvasStl>
      <HudPlacarStl>
        <TimePlacarStl $team="blue">
          <span>{blueLabel}</span>
          <span>{hud.scoreBlue}</span>
        </TimePlacarStl>
        <CentroRelogioStl>
          <span>
            {hud.half}ºT · {formatClock(hud.clockSeconds)}
          </span>
          {hud.pauseQueued && <AvisoPausaStl>Pausa agendada para próxima bola parada</AvisoPausaStl>}
        </CentroRelogioStl>
        <TimePlacarStl $team="white">
          <span>{hud.scoreWhite}</span>
          <span>{whiteLabel}</span>
        </TimePlacarStl>
      </HudPlacarStl>

      {lineup.some(athlete => athlete.profile) && (
        <CondicaoStl open={hud.phase === 'kickoff' || undefined}>
          <summary>Condição dos atletas</summary>
          {(['blue', 'white'] as const).map(team => (
            <p key={team}>
              <strong>{team === 'blue' ? blueLabel : whiteLabel}</strong>{' '}
              {lineup.filter(athlete => athlete.team === team).map(({ id, role, profile }) => (
                <span key={id} title={`Condição ${profile?.condition ?? 0}`}>
                  {role} {CONDITION_ARROWS[(profile?.condition ?? 0) + 2]}{' '}
                </span>
              ))}
            </p>
          ))}
        </CondicaoStl>
      )}
      <CanvasElementStl ref={canvasRef} width={PITCH_WIDTH} height={PITCH_HEIGHT} data-testid="match-canvas" />

      {!isSpectator && (
        <AcoesPartidaStl>
          {hud.phase === 'paused_dead_ball' ? (
            <BotaoHudStl type="button" onClick={() => sendMessage({ type: 'match:resume', payload: { matchId } })}>
              Retomar Partida
            </BotaoHudStl>
          ) : (
            <BotaoHudStl type="button" onClick={handlePauseToggle}>
              {hud.pauseQueued ? 'Cancelar Pausa (P)' : 'Pedir Pausa (P)'}
            </BotaoHudStl>
          )}
        </AcoesPartidaStl>
      )}

      {isHost && hud.phase === 'paused_disconnect' && (
        <AcoesPartidaStl>
          <BotaoHudStl
            type="button"
            onClick={() =>
              sendMessage({
                type: 'match:host_disconnect_decision',
                payload: { matchId, action: 'wait' },
              })
            }
          >
            Aguardar Reconexão
          </BotaoHudStl>
          <BotaoHudStl
            type="button"
            onClick={() =>
              sendMessage({
                type: 'match:host_disconnect_decision',
                payload: { matchId, action: 'forfeit_wo' },
              })
            }
          >
            Aplicar W.O. (3–0)
          </BotaoHudStl>
          <BotaoHudStl
            type="button"
            onClick={() =>
              sendMessage({
                type: 'match:host_disconnect_decision',
                payload: { matchId, action: 'restart' },
              })
            }
          >
            Reiniciar Partida
          </BotaoHudStl>
        </AcoesPartidaStl>
      )}
    </ContainerCanvasStl>
  );
}
