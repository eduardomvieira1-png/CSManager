/** Simula temporadas inteiras sem interface (o usuário joga no modo rápido). */
import { currentRanking } from '../src/game/calendar';
import { newGame } from '../src/game/init';
import { advanceDay, applySeries, runSeries, userMatchToday } from '../src/game/sim';
import { money, ovr } from '../src/game/util';

const seasons = Number(process.argv[2] ?? 1);
const s = newGame(process.argv[3] ?? 'furia', 'Teste', 42);
const t0 = Date.now();
const endDay = 365 * seasons;
while (s.day < endDay && !s.fired) {
  if (advanceDay(s) === 'match') {
    const m = userMatchToday(s)!;
    applySeries(s, m, runSeries(s, m));
  }
}
console.log(`${seasons} temporada(s) em ${Date.now() - t0} ms. Dia ${s.day}, demitido: ${!!s.fired}`);
console.log('\nCampeões:');
for (const h of s.history) console.log(`  ${h.tournament.padEnd(30)} ${s.teams[h.winner]?.name ?? '?'}  (usuário: ${h.userPlace ?? '-'})`);
console.log('\nRanking:');
currentRanking(s).forEach((r, i) => {
  const t = s.teams[r.teamId];
  const o = t.roster.slice(0, 5).reduce((a, id) => a + ovr(s.players[id]), 0) / 5;
  console.log(`  ${String(i + 1).padStart(2)}. ${t.name.padEnd(16)} ${String(r.points).padStart(5)} pts  nível ${o.toFixed(1)}  caixa ${money(t.budget)}  elenco ${t.roster.length}`);
});
console.log('\nÚltimas notícias:');
for (const n of s.news.slice(0, 8)) console.log(`  [${n.kind}] ${n.title}`);
const top = Object.values(s.players).filter((p) => p.career.maps > 20).sort((a, b) => b.career.ratingSum / b.career.maps - a.career.ratingSum / a.career.maps).slice(0, 8);
console.log('\nMelhores jogadores (rating médio na carreira):');
for (const p of top) console.log(`  ${p.nick.padEnd(12)} ${(p.career.ratingSum / p.career.maps).toFixed(2)}  ${p.career.maps} mapas  idade ${p.age}  nível ${ovr(p).toFixed(1)}`);
