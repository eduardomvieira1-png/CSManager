import { describe, expect, it } from 'vitest';
import { TEAMS, teamById } from '../src/data/teams';
import { simulateMap, simulateSeries, veto } from '../src/engine/match';
import { Rng } from '../src/engine/rng';
import { mergeStats, rating } from '../src/engine/stats';
import { MAP_POOL } from '../src/engine/types';

const A = teamById('furia');
const B = teamById('vitality');

describe('Rng', () => {
  it('é determinístico', () => {
    const a = new Rng(1);
    const b = new Rng(1);
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });
});

describe('Base de dados', () => {
  it('todo time tem 5 jogadores, 1 IGL e atributos entre 1 e 20', () => {
    for (const t of TEAMS) {
      expect(t.players).toHaveLength(5);
      expect(t.players.filter((p) => p.isIgl)).toHaveLength(1);
      for (const p of t.players) for (const v of Object.values(p.attrs)) expect(v).toBeGreaterThanOrEqual(1), expect(v).toBeLessThanOrEqual(20);
    }
  });
});

describe('Mapa', () => {
  it('mesma seed gera o mesmo resultado', () => {
    const r1 = simulateMap(A, B, 'Mirage', 'CT', new Rng(99));
    const r2 = simulateMap(A, B, 'Mirage', 'CT', new Rng(99));
    expect(r1.scoreA).toBe(r2.scoreA);
    expect(r1.scoreB).toBe(r2.scoreB);
    expect(r1.stats).toEqual(r2.stats);
  });

  it('placares seguem as regras do MR12 com prorrogação MR3', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 300; i++) {
      const r = simulateMap(A, B, rng.pick(MAP_POOL), 'T', rng);
      const hi = Math.max(r.scoreA, r.scoreB);
      const lo = Math.min(r.scoreA, r.scoreB);
      expect(r.rounds.length).toBe(hi + lo);
      if (r.overtimes === 0) {
        expect(hi).toBe(13);
        expect(lo).toBeLessThanOrEqual(11);
      } else {
        expect((hi - 13) % 3).toBe(0);
        expect(hi - lo).toBeGreaterThanOrEqual(1);
        expect(hi - lo).toBeLessThanOrEqual(4);
      }
    }
  });

  it('dinheiro fica entre 0 e 16000 e kills = mortes', () => {
    const rng = new Rng(3);
    for (let i = 0; i < 50; i++) {
      const r = simulateMap(A, B, 'Nuke', 'CT', rng, {
        onRound: (_r, a, b) => {
          for (const s of [...a.ps, ...b.ps]) {
            expect(s.money).toBeGreaterThanOrEqual(0);
            expect(s.money).toBeLessThanOrEqual(16000);
          }
        },
      });
      const kills = r.stats.reduce((x, s) => x + s.kills, 0);
      const deaths = r.stats.reduce((x, s) => x + s.deaths, 0);
      expect(kills).toBe(deaths);
    }
  });
});

describe('Veto e série', () => {
  it('veto MD3 tem 4 bans, 2 picks e 1 decisivo, sem repetir mapa', () => {
    const v = veto(A, B, 3, new Rng(1));
    expect(v.filter((s) => s.action === 'ban')).toHaveLength(4);
    expect(v.filter((s) => s.action === 'pick')).toHaveLength(2);
    expect(v.filter((s) => s.action === 'decider')).toHaveLength(1);
    expect(new Set(v.map((s) => s.map)).size).toBe(7);
  });

  it('série termina quando alguém faz maioria', () => {
    for (let seed = 0; seed < 30; seed++) {
      const s = simulateSeries(A, B, 3, seed);
      expect(Math.max(s.mapsA, s.mapsB)).toBe(2);
      expect(s.maps.length).toBe(s.mapsA + s.mapsB);
    }
  });
});

describe('Estatísticas', () => {
  it('rating médio fica perto de 1.0', () => {
    const rng = new Rng(11);
    const maps = Array.from({ length: 200 }, () => {
      const [a, b] = rng.shuffle(TEAMS).slice(0, 2);
      return simulateMap(a, b, rng.pick(MAP_POOL), 'CT', rng);
    });
    const all = mergeStats(maps.flatMap((m) => m.stats));
    const avg = all.reduce((x, s) => x + rating(s) * s.rounds, 0) / all.reduce((x, s) => x + s.rounds, 0);
    expect(avg).toBeGreaterThan(0.9);
    expect(avg).toBeLessThan(1.1);
  });
});
