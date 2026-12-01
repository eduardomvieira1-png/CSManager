import { describe, expect, it } from 'vitest';
import { currentRanking } from '../src/game/calendar';
import { newGame } from '../src/game/init';
import { advanceDay, applySeries, runSeries, userMatchToday } from '../src/game/sim';
import { buyPlayer, releasePlayer } from '../src/game/transfers';
import { ovr } from '../src/game/util';

function playDays(s: ReturnType<typeof newGame>, days: number) {
  const end = s.day + days;
  while (s.day < end && !s.fired) {
    if (advanceDay(s) === 'match') {
      const m = userMatchToday(s)!;
      applySeries(s, m, runSeries(s, m));
    }
  }
}

describe('Carreira', () => {
  it('uma temporada inteira roda e mantém o mundo consistente', () => {
    const s = newGame('pain', 'Teste', 7);
    playDays(s, 370);
    expect(s.season).toBe(2028);
    const done = s.tournaments.filter((t) => t.id.startsWith('2027'));
    expect(done.every((t) => t.status === 'done')).toBe(true);
    for (const t of done) expect(Object.values(t.placements).filter((p) => p === 1)).toHaveLength(1);
    for (const t of Object.values(s.teams)) {
      expect(t.roster.length).toBeGreaterThanOrEqual(5);
      expect(Number.isFinite(t.budget)).toBe(true);
      for (const id of t.roster) expect(s.players[id].teamId).toBe(t.id);
    }
    for (const p of Object.values(s.players)) for (const v of Object.values(p.attrs)) expect(v).toBeGreaterThanOrEqual(1), expect(v).toBeLessThanOrEqual(20);
    expect(currentRanking(s)).toHaveLength(16);
  });

  it('save é JSON puro e volta igual', () => {
    const s = newGame('furia', 'Teste', 3);
    playDays(s, 40);
    const copy = JSON.parse(JSON.stringify(s));
    expect(copy).toEqual(s);
  });

  it('contratar agente livre e dispensar jogador', () => {
    const s = newGame('furia', 'Teste', 5);
    const fa = Object.values(s.players).filter((p) => !p.teamId).sort((a, b) => ovr(b) - ovr(a))[0];
    const r1 = buyPlayer(s, fa.id, 0, 1000, 2);
    expect(r1.ok).toBe(false); // salário baixo demais
    const r2 = buyPlayer(s, fa.id, 0, 200000, 2);
    expect(r2.ok).toBe(true);
    expect(s.teams.furia.roster).toContain(fa.id);
    const r3 = releasePlayer(s, fa.id);
    expect(r3.ok).toBe(true);
    expect(s.players[fa.id].teamId).toBeNull();
  });
});
