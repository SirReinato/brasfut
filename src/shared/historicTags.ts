import type { HistoricTag, MatchMode } from './types.js';

export interface HistoricEvaluationInput {
  mode: MatchMode;
  blueScore: number;
  whiteScore: number;
  maxDeficitOvercome: number;
  isForfeit: boolean;
}

export function evaluateHistoricTags(input: HistoricEvaluationInput): HistoricTag[] {
  if (input.mode === 'solo' || input.isForfeit) {
    return [];
  }

  const tags: HistoricTag[] = [];
  const totalGoals = input.blueScore + input.whiteScore;
  const diff = Math.abs(input.blueScore - input.whiteScore);
  const isDraw = input.blueScore === input.whiteScore;

  if (!isDraw && input.maxDeficitOvercome >= 2) {
    tags.push('VIRADA_HISTORICA');
  }

  if (totalGoals >= 8 || (isDraw && totalGoals >= 6)) {
    tags.push('CHUVA_DE_GOLS');
  }

  if (diff >= 5) {
    tags.push('GOLEADA');
  }

  if (input.mode === 'tournament_final') {
    tags.push('FINAL_DECISIVA');
  }

  return tags;
}
