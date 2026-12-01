/**
 * Simula milhares de mapas e compara métricas com valores de referência do CS2 profissional.
 * Uso: npm run calibrate -- [nMapas]
 */
import { TEAMS, teamOvr } from '../src/data/teams';
import { simulateMap } from '../src/engine/match';
import { Rng } from '../src/engine/rng';
import { mergeStats, rating, adr } from '../src/engine/stats';
import { MAP_POOL, type MapName, type MapResult, type BuyType } from '../src/engine/types';

const N = Number(process.argv[2] ?? 3000);
const rng = new Rng(12345);
const results: MapResult[] = [];
let favWins = 0;
let favGames = 0;
const t0 = Date.now();

for (let i = 0; i < N; i++) {
  const [a, b] = rng.shuffle(TEAMS).slice(0, 2);
  const map = rng.pick(MAP_POOL);
  const r = simulateMap(a, b, map, rng.chance(0.5) ? 'CT' : 'T', rng);
  results.push(r);
  const diff = teamOvr(a) - teamOvr(b);
  if (Math.abs(diff) >= 0.8) {
    favGames++;
    if ((diff > 0) === (r.winnerId === a.id)) favWins++;
  }
}
const ms = Date.now() - t0;

const ctByMap = new Map<MapName, [number, number]>();
let pistolConv = 0, pistolConvN = 0;
const buyMatch = new Map<string, [number, number]>();
const reasons = new Map<string, number>();
let rounds = 0, ot = 0, blowouts = 0, close = 0;

for (const r of results) {
  if (r.overtimes) ot++;
  const total = r.scoreA + r.scoreB;
  const loser = Math.min(r.scoreA, r.scoreB);
  if (loser <= 5 && !r.overtimes) blowouts++;
  if (loser >= 10) close++;
  for (const rd of r.rounds) {
    rounds++;
    const c = ctByMap.get(r.map) ?? [0, 0];
    c[0] += rd.winnerSide === 'CT' ? 1 : 0;
    c[1]++;
    ctByMap.set(r.map, c);
    reasons.set(rd.reason, (reasons.get(rd.reason) ?? 0) + 1);
    // Desempenho por matchup de compra, do ponto de vista do TR
    const k = `${rd.buyT} vs ${rd.buyCT}`;
    const bm = buyMatch.get(k) ?? [0, 0];
    bm[0] += rd.winnerSide === 'T' ? 1 : 0;
    bm[1]++;
    buyMatch.set(k, bm);
  }
  // Conversão do pistol: quem vence R1/R13 vence o round seguinte
  for (const p of [1, 13]) {
    const r1 = r.rounds[p - 1];
    const r2 = r.rounds[p];
    if (r1 && r2) {
      pistolConvN++;
      if (r1.winnerTeamId === r2.winnerTeamId) pistolConv++;
    }
  }
  void total;
}

const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1) + '%' : '-');
const line = (name: string, value: string, ref: string) => console.log(`  ${name.padEnd(42)} ${value.padStart(8)}   ref: ${ref}`);

console.log(`\nCalibração — ${N} mapas em ${ms} ms (${(ms / N).toFixed(2)} ms/mapa)\n`);
console.log('Geral');
line('Rounds por mapa', (rounds / N).toFixed(1), '~21–22');
line('Mapas com prorrogação', pct(ot, N), '~8–12%');
line('Mapas "atropelo" (perdedor ≤5)', pct(blowouts, N), '~25–30%');
line('Mapas apertados (perdedor ≥10)', pct(close, N), '~35–40%');
line('Favorito vence o mapa (dif. ≥0.8)', pct(favWins, favGames), '~60–70%');
line('Vencedor do pistol vence o round 2', pct(pistolConv, pistolConvN), '~75–85%');

console.log('\nVitória do CT por mapa');
const refCT: Record<MapName, string> = {
  Ancient: '~52–54%', Anubis: '~46–48%', Dust2: '~48–50%', Inferno: '~51–53%', Mirage: '~50–52%', Nuke: '~54–57%', Train: '~53–55%',
};
for (const m of MAP_POOL) {
  const c = ctByMap.get(m);
  if (c) line(m, pct(c[0], c[1]), refCT[m]);
}

console.log('\nVitória do TR por compra (TR vs CT)');
const refBuy: Record<string, string> = {
  'full vs full': '~45–50%', 'eco vs full': '~8–15%', 'full vs eco': '~85–92%',
  'force vs full': '~25–35%', 'full vs force': '~65–75%', 'pistol vs pistol': '~48–50%',
};
const order: string[] = ['pistol vs pistol', 'full vs full', 'eco vs full', 'full vs eco', 'force vs full', 'full vs force'];
for (const k of order) {
  const v = buyMatch.get(k);
  if (v) line(`${k} (n=${v[1]})`, pct(v[0], v[1]), refBuy[k]);
}

console.log('\nComo os rounds terminam');
for (const [k, v] of reasons) line(k, pct(v, rounds), k === 'elimination' ? '~65–75%' : k === 'bomb' ? '~12–18%' : k === 'defuse' ? '~4–7%' : '~3–6%');

const all = mergeStats(results.flatMap((r) => r.stats)).filter((s) => s.rounds > 200);
const avgRating = all.reduce((a, s) => a + rating(s) * s.rounds, 0) / all.reduce((a, s) => a + s.rounds, 0);
console.log('\nJogadores');
line('Rating médio (ponderado)', avgRating.toFixed(3), '1.00');
const top = [...all].sort((a, b) => rating(b) - rating(a));
console.log('\n  Top 10 por rating:');
for (const s of top.slice(0, 10)) console.log(`    ${s.nick.padEnd(12)} ${rating(s).toFixed(2)}  ADR ${adr(s).toFixed(1)}  K/D ${(s.kills / s.deaths).toFixed(2)}`);
console.log('\n  Piores 5:');
for (const s of top.slice(-5)) console.log(`    ${s.nick.padEnd(12)} ${rating(s).toFixed(2)}  ADR ${adr(s).toFixed(1)}  K/D ${(s.kills / s.deaths).toFixed(2)}`);
void ({} as BuyType);
