import { useEffect, useState } from 'react';
import styled from 'styled-components';
import { api } from '../../services/api';

const HistoryWrapperStl = styled.div`
  max-width: 1040px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
`;

const TabsBarraStl = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
  flex-wrap: wrap;
`;

const TabBotaoStl = styled.button<{ $active: boolean }>`
  padding: 8px 16px;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  border: 1px solid ${({ theme, $active }) => ($active ? theme.colors.primary : theme.colors.border)};
  background-color: ${({ theme, $active }) =>
    $active ? theme.colors.primary : theme.colors.surface};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-weight: 600;
`;

const CardTabelaStl = styled.section`
  padding: ${({ theme }) => theme.spacing.lg};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.borderRadius.lg};
  overflow-x: auto;
`;

const TabelaDadosStl = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;

  th,
  td {
    text-align: left;
    padding: 10px 12px;
    border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  }
  th {
    color: ${({ theme }) => theme.colors.textSecondary};
  }
`;

const TagPillStl = styled.span`
  display: inline-block;
  margin-right: 6px;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.borderRadius.full};
  background-color: rgba(31, 111, 235, 0.2);
  border: 1px solid #58a6ff;
  color: #58a6ff;
  font-size: 0.75rem;
`;

type SummaryData = Awaited<ReturnType<typeof api.getStatsSummary>>;
type TabKey = 'pvp' | 'solo' | 'records' | 'historic';

export function History() {
  const [data, setData] = useState<SummaryData | null>(null);
  const [tab, setTab] = useState<TabKey>('pvp');
  const [tagFilter, setTagFilter] = useState<string>('ALL');

  useEffect(() => {
    void api.getStatsSummary().then(setData);
  }, []);

  if (!data) {
    return <HistoryWrapperStl>Carregando histórico e recordes...</HistoryWrapperStl>;
  }

  const filteredHistoric =
    tagFilter === 'ALL'
      ? data.historicMatches
      : data.historicMatches.filter((m) => m.historicTags.includes(tagFilter));

  return (
    <HistoryWrapperStl>
      <TabsBarraStl>
        <TabBotaoStl type="button" $active={tab === 'pvp'} onClick={() => setTab('pvp')}>
          Ranking PvP LAN
        </TabBotaoStl>
        <TabBotaoStl type="button" $active={tab === 'solo'} onClick={() => setTab('solo')}>
          Ranking Solo (Bot)
        </TabBotaoStl>
        <TabBotaoStl type="button" $active={tab === 'records'} onClick={() => setTab('records')}>
          Recordes de Gols
        </TabBotaoStl>
        <TabBotaoStl type="button" $active={tab === 'historic'} onClick={() => setTab('historic')}>
          Jogos Históricos ({data.historicMatches.length})
        </TabBotaoStl>
      </TabsBarraStl>

      {(tab === 'pvp' || tab === 'solo') && (
        <CardTabelaStl>
          <TabelaDadosStl>
            <thead>
              <tr>
                <th>Jogador</th>
                <th>J</th>
                <th>V</th>
                <th>E</th>
                <th>D</th>
                <th>GP</th>
                <th>GC</th>
              </tr>
            </thead>
            <tbody>
              {(tab === 'pvp' ? data.pvpLeaderboard : data.soloLeaderboard).map((row) => (
                <tr key={row.userId}>
                  <td>{row.displayName}</td>
                  <td>{row.matches}</td>
                  <td>{row.wins}</td>
                  <td>{row.draws}</td>
                  <td>{row.losses}</td>
                  <td>{row.goalsFor}</td>
                  <td>{row.goalsAgainst}</td>
                </tr>
              ))}
            </tbody>
          </TabelaDadosStl>
        </CardTabelaStl>
      )}

      {tab === 'records' && (
        <CardTabelaStl>
          <TabelaDadosStl>
            <thead>
              <tr>
                <th>Jogador</th>
                <th>Modo</th>
                <th>Máx. Gols em 1 Partida</th>
              </tr>
            </thead>
            <tbody>
              {data.goalRecords.map((rec, idx) => (
                <tr key={`${rec.mode}-${rec.displayName}-${idx}`}>
                  <td>{rec.displayName}</td>
                  <td>{rec.mode.toUpperCase()}</td>
                  <td>{rec.maxGoalsInMatch}</td>
                </tr>
              ))}
            </tbody>
          </TabelaDadosStl>
        </CardTabelaStl>
      )}

      {tab === 'historic' && (
        <CardTabelaStl>
          <TabsBarraStl style={{ marginBottom: 12 }}>
            {['ALL', 'VIRADA_HISTORICA', 'CHUVA_DE_GOLS', 'GOLEADA', 'FINAL_DECISIVA'].map(
              (tag) => (
                <TabBotaoStl
                  key={tag}
                  type="button"
                  $active={tagFilter === tag}
                  onClick={() => setTagFilter(tag)}
                >
                  {tag === 'ALL' ? 'Todas' : tag}
                </TabBotaoStl>
              ),
            )}
          </TabsBarraStl>
          <TabelaDadosStl>
            <thead>
              <tr>
                <th>Confronto</th>
                <th>Placar</th>
                <th>Tags</th>
                <th>Data</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistoric.map((m) => (
                <tr key={m.id}>
                  <td>
                    {m.blueDisplayName} vs {m.whiteDisplayName}
                  </td>
                  <td>
                    {m.blueScore} x {m.whiteScore}
                  </td>
                  <td>
                    {m.historicTags.map((t) => (
                      <TagPillStl key={t}>{t}</TagPillStl>
                    ))}
                  </td>
                  <td>{m.playedAt}</td>
                </tr>
              ))}
            </tbody>
          </TabelaDadosStl>
        </CardTabelaStl>
      )}
    </HistoryWrapperStl>
  );
}
