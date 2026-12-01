import type { PlayerMapStats } from './types';

/**
 * Rating no estilo do "Rating 1.0" público da HLTV:
 * (KillRating + 0.7 * SurvivalRating + MultiKillRating) / 2.7
 */
export function rating(s: PlayerMapStats): number {
  if (!s.rounds) return 0;
  const killR = s.kills / s.rounds / 0.679;
  const survR = (s.rounds - s.deaths) / s.rounds / 0.317;
  const mk = s.multiKills;
  const rmk = (mk[1] + 4 * mk[2] + 9 * mk[3] + 16 * mk[4] + 25 * mk[5]) / s.rounds / 1.277;
  return (killR + 0.7 * survR + rmk) / 2.7;
}

export const adr = (s: PlayerMapStats) => (s.rounds ? s.damage / s.rounds : 0);
export const kast = (s: PlayerMapStats) => (s.rounds ? (s.kastRounds / s.rounds) * 100 : 0);

export function mergeStats(list: PlayerMapStats[]): PlayerMapStats[] {
  const by = new Map<string, PlayerMapStats>();
  for (const s of list) {
    const cur = by.get(s.playerId);
    if (!cur) {
      by.set(s.playerId, { ...s, multiKills: [...s.multiKills] });
      continue;
    }
    for (const k of ['rounds', 'kills', 'deaths', 'assists', 'damage', 'headshots', 'firstKills', 'firstDeaths', 'clutchesWon', 'clutchesPlayed', 'kastRounds'] as const) {
      cur[k] += s[k];
    }
    s.multiKills.forEach((v, i) => (cur.multiKills[i] += v));
  }
  return [...by.values()];
}
