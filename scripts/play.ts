/**
 * Simula uma série e narra no terminal.
 * Uso: npm run play -- <timeA> <timeB> [bo1|bo3|bo5] [seed] [--feed]
 * Ex.: npm run play -- furia vitality bo3 42 --feed
 */
import { TEAMS, teamById } from '../src/data/teams';
import { simulateSeries } from '../src/engine/match';
import { adr, kast, mergeStats, rating } from '../src/engine/stats';
import type { BuyType, PlayerMapStats, RoundSummary } from '../src/engine/types';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const feed = process.argv.includes('--feed');
if (args.length < 2) {
  console.log('Times disponíveis:', TEAMS.map((t) => t.id).join(', '));
  process.exit(0);
}
const A = teamById(args[0]);
const B = teamById(args[1]);
const bo = Number((args[2] ?? 'bo3').replace('bo', '')) as 1 | 3 | 5;
const seed = Number(args[3] ?? Date.now() % 1e9);

const BUY: Record<BuyType, string> = { pistol: 'pistol', eco: 'eco', force: 'force', full: 'full' };
const REASON = { elimination: 'eliminação', bomb: 'bomba explodiu', defuse: 'defuse', time: 'tempo' } as const;
const STYLE_T = { default: 'default', execute: 'execute', rush: 'rush', fake: 'fake' } as const;
const STYLE_CT = { standard: 'padrão', stack: 'stack', aggressive: 'agressivo', retake: 'retake' } as const;
const tagOf = (id: string) => (id === A.id ? A.tag : B.tag);
const pad = (s: string | number, n: number) => String(s).padEnd(n);
const padl = (s: string | number, n: number) => String(s).padStart(n);

console.log(`\n=== ${A.name} vs ${B.name} — MD${bo} (seed ${seed}) ===\n`);

const res = simulateSeries(A, B, bo, seed, {
  onMapStart: (map, side) => {
    console.log(`\n--- ${map} — ${A.tag} começa de ${side} ---`);
  },
  onRound: (r: RoundSummary) => {
    const tTag = tagOf(r.tTeamId);
    const ctTag = r.tTeamId === A.id ? B.tag : A.tag;
    const half = r.number === 13 ? '\n  -- troca de lado --\n' : '';
    process.stdout.write(half);
    const win = tagOf(r.winnerTeamId);
    console.log(
      `  R${padl(r.number, 2)} ${padl(r.scoreAfter[0], 2)}-${pad(r.scoreAfter[1], 2)} ` +
      `${pad(win, 5)} (${r.winnerSide}, ${REASON[r.reason]})  ` +
      `TR ${tTag} ${BUY[r.buyT]}/${STYLE_T[r.tStyle]} ${r.site} · CT ${ctTag} ${BUY[r.buyCT]}/${STYLE_CT[r.ctStyle]}`,
    );
    if (feed) {
      for (const e of r.events) {
        if (e.kind === 'kill') {
          console.log(`       ${e.killer} [${e.weapon}${e.headshot ? ' HS' : ''}] ${e.victim}${e.trade ? ' (trade)' : ''}${e.assister ? ` +${e.assister}` : ''}`);
        } else if (e.kind === 'plant') console.log(`       💣 ${e.player} planta no ${e.site}`);
        else if (e.kind === 'defuse') console.log(`       ✂ ${e.player} desarma`);
        else if (e.kind === 'save') console.log(`       ${e.side} salvam as armas`);
        else console.log(`       ${e.text}`);
      }
    }
  },
});

console.log('\nVeto:');
for (const v of res.veto) {
  const who = v.teamId ? tagOf(v.teamId) : '—';
  console.log(`  ${pad(who, 5)} ${v.action === 'ban' ? 'bane' : v.action === 'pick' ? 'escolhe' : 'decisivo'} ${v.map}`);
}

const table = (stats: PlayerMapStats[]) => {
  console.log(`  ${pad('Jogador', 12)} ${padl('K', 3)}-${pad('D', 3)} ${padl('+/-', 4)} ${padl('ADR', 6)} ${padl('KAST', 6)} ${padl('FK', 3)} ${padl('Rating', 7)}`);
  for (const tid of [A.id, B.id]) {
    const rows = stats.filter((s) => s.teamId === tid).sort((x, y) => rating(y) - rating(x));
    console.log(`  ${tagOf(tid)}`);
    for (const s of rows) {
      console.log(
        `  ${pad(s.nick, 12)} ${padl(s.kills, 3)}-${pad(s.deaths, 3)} ${padl((s.kills - s.deaths > 0 ? '+' : '') + (s.kills - s.deaths), 4)} ` +
        `${padl(adr(s).toFixed(1), 6)} ${padl(kast(s).toFixed(0) + '%', 6)} ${padl(s.firstKills, 3)} ${padl(rating(s).toFixed(2), 7)}`,
      );
    }
  }
};

for (const m of res.maps) {
  console.log(`\n${m.map}: ${A.tag} ${m.scoreA} x ${m.scoreB} ${B.tag}${m.overtimes ? ` (${m.overtimes} prorrogação)` : ''}`);
  table(m.stats);
}
console.log(`\nResultado: ${A.name} ${res.mapsA} x ${res.mapsB} ${B.name} — vitória de ${res.winnerId === A.id ? A.name : B.name}`);
if (res.maps.length > 1) {
  console.log('\nSérie completa:');
  table(mergeStats(res.maps.flatMap((m) => m.stats)));
}
