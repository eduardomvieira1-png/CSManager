import { simulateSeries } from '../engine/match';
import { rating } from '../engine/stats';
import type { Attributes, Player, SeriesResult, Team } from '../engine/types';
import { MAP_POOL } from '../engine/types';
import {
  addRankingPoints, advanceTournament, createSeasonCalendar, currentRanking, placeLabel, prizeFor, rankOf, startTournament,
} from './calendar';
import { boardObjective, generateProspect, pushNews } from './init';
import { aiWeeklyTransfers, ensureFullRosters, maybeIncomingOffer } from './transfers';
import type { GameState, Match, PlayerRec, TeamRec, Tournament } from './types';
import { blankCareer, clamp20, expectedWage, gameRng, money, ovr, value, weekday, yearOf } from './util';

export function buildTeam(s: GameState, teamId: string): Team {
  const t = s.teams[teamId];
  const players = t.roster.slice(0, 5).map((id) => s.players[id] as Player);
  if (!players.some((p) => p.isIgl) && players.length) {
    const best = [...players].sort((a, b) => b.attrs.leadership - a.attrs.leadership)[0];
    players.splice(players.indexOf(best), 1, { ...best, isIgl: true });
  }
  return { id: t.id, name: t.name, tag: t.tag, country: t.country, players, mapSkill: t.mapSkill, tactics: t.tactics };
}

export function formBonus(s: GameState) {
  return (p: Player) => {
    const r = s.players[p.id];
    if (!r) return 0;
    return (r.morale - 12) * 0.08 - r.fatigue * 0.012;
  };
}

/** Partidas de hoje ainda não jogadas. */
export function todaysMatches(s: GameState): Match[] {
  return s.tournaments.filter((t) => t.status === 'running').flatMap((t) => t.matches.filter((m) => m.day === s.day && !m.result));
}

export function userMatchToday(s: GameState): Match | undefined {
  return todaysMatches(s).find((m) => m.teamA === s.userTeamId || m.teamB === s.userTeamId);
}

export function nextUserMatch(s: GameState): Match | undefined {
  return s.tournaments
    .flatMap((t) => t.matches)
    .filter((m) => !m.result && (m.teamA === s.userTeamId || m.teamB === s.userTeamId))
    .sort((a, b) => a.day - b.day)[0];
}

export function runSeries(s: GameState, m: Match, seed?: number): SeriesResult {
  const rng = gameRng(s);
  return simulateSeries(buildTeam(s, m.teamA), buildTeam(s, m.teamB), m.bestOf, seed ?? rng.int(1, 1e9), { formBonus: formBonus(s) });
}

/** Aplica o resultado de uma série ao estado do jogo. */
export function applySeries(s: GameState, m: Match, r: SeriesResult) {
  let mvp = '';
  let best = -1;
  const perPlayer = new Map<string, number[]>();
  for (const map of r.maps) {
    for (const st of map.stats) {
      const p = s.players[st.playerId];
      if (!p) continue;
      const rt = rating(st);
      for (const c of [p.season, p.career]) {
        c.maps++;
        c.rounds += st.rounds;
        c.kills += st.kills;
        c.deaths += st.deaths;
        c.damage += st.damage;
        c.ratingSum += rt;
      }
      perPlayer.set(p.id, [...(perPlayer.get(p.id) ?? []), rt]);
      p.fatigue = Math.min(100, p.fatigue + 2.5);
    }
    const ta = s.teams[m.teamA];
    const tb = s.teams[m.teamB];
    for (const t of [ta, tb]) t.mapSkill[map.map] = Math.min(20, t.mapSkill[map.map] + 0.04);
  }
  for (const [id, rts] of perPlayer) {
    const p = s.players[id];
    const avg = rts.reduce((a, b) => a + b, 0) / rts.length;
    p.recent = [...p.recent, avg].slice(-10);
    const won = p.teamId === r.winnerId;
    p.morale = clamp20(p.morale + (won ? 0.8 : -0.6) + (avg - 1) * 2);
    if (avg > best && won) {
      best = avg;
      mvp = p.nick;
    }
  }
  m.result = {
    winnerId: r.winnerId,
    mapsA: r.mapsA,
    mapsB: r.mapsB,
    maps: r.maps.map((x) => ({ map: x.map, scoreA: x.scoreA, scoreB: x.scoreB })),
    mvp,
  };
  if (m.teamA === s.userTeamId || m.teamB === s.userTeamId) {
    const won = r.winnerId === s.userTeamId;
    const opp = s.teams[m.teamA === s.userTeamId ? m.teamB : m.teamA];
    const score = m.teamA === s.userTeamId ? `${r.mapsA}-${r.mapsB}` : `${r.mapsB}-${r.mapsA}`;
    const maps = r.maps.map((x) => (m.teamA === s.userTeamId ? `${x.map} ${x.scoreA}-${x.scoreB}` : `${x.map} ${x.scoreB}-${x.scoreA}`)).join(', ');
    pushNews(s, `${won ? 'Vitória' : 'Derrota'} contra ${opp.name} (${score})`, `${m.stage}. ${maps}. MVP da série: ${mvp || '—'}.`, 'result');
    s.board.confidence = Math.max(0, Math.min(100, s.board.confidence + (won ? 0.6 : -0.4)));
  }
}

function finishTournament(s: GameState, t: Tournament) {
  addRankingPoints(s, t);
  for (const [teamId, place] of Object.entries(t.placements)) {
    const prize = prizeFor(t, place);
    const team = s.teams[teamId];
    team.budget += prize;
    if (teamId === s.userTeamId) {
      s.finances.push({ day: s.day, label: `Premiação · ${t.name}`, amount: prize });
    }
    team.reputation = Math.max(10, Math.min(100, team.reputation + (({ 1: 4, 2: 2, 3: 1 } as Record<number, number>)[place] ?? (place >= 12 ? -1 : 0))));
  }
  const champ = Object.entries(t.placements).find(([, p]) => p === 1)?.[0];
  const userPlace = t.placements[s.userTeamId];
  s.history.push({ season: s.season, tournament: t.name, winner: champ ?? '', userPlace });
  if (champ) {
    pushNews(s, `${s.teams[champ].name} vence o ${t.name}`, `Premiação de ${money(prizeFor(t, 1))} para o campeão.${userPlace ? ` Seu time: ${placeLabel(userPlace)} (${money(prizeFor(t, userPlace))}).` : ''}`, 'tournament');
  }
  if (userPlace) s.board.confidence = Math.max(0, Math.min(100, s.board.confidence + (({ 1: 15, 2: 8, 3: 4, 5: 0 } as Record<number, number>)[userPlace] ?? -4)));
}

/**
 * Avança um dia. Retorna 'match' se o time do usuário joga hoje (e não avança),
 * ou 'day' quando o dia passou.
 */
export function advanceDay(s: GameState): 'match' | 'day' {
  for (const t of s.tournaments) {
    if (t.status === 'upcoming' && t.startDay === s.day) {
      startTournament(s, t);
      if (t.teams.includes(s.userTeamId)) pushNews(s, `${t.name} começa hoje`, `Seu time está entre os ${t.teams.length} participantes. Formato: ${t.format === 'swiss' ? 'sistema suíço + playoffs' : 'eliminatória com 8 times'}.`, 'tournament');
    }
  }
  const um = userMatchToday(s);
  if (um) {
    signStandIns(s);
    return 'match';
  }
  for (const m of todaysMatches(s)) applySeries(s, m, runSeries(s, m));
  for (const t of s.tournaments.filter((x) => x.status === 'running')) {
    advanceTournament(s, t);
    if (t.status === 'done') finishTournament(s, t);
  }
  const prevYear = yearOf(s.day);
  s.day++;
  if (weekday(s.day) === 1) weeklyTick(s);
  for (const [id, readyDay] of Object.entries(s.scouting)) {
    if (s.day >= readyDay) {
      delete s.scouting[id];
      s.scouted[id] = s.day;
      const p = s.players[id];
      if (p) pushNews(s, `Relatório do olheiro: ${p.nick}`, `Atributos completos de ${p.nick} disponíveis. Nível estimado ${ovr(p).toFixed(1)}, potencial ${p.potential}.`, 'scout');
    }
  }
  if (yearOf(s.day) !== prevYear) seasonEnd(s);
  return 'day';
}

/** Avança até o próximo evento importante (partida do usuário) ou até `maxDays`. */
export function advanceUntilEvent(s: GameState, maxDays = 60): 'match' | 'day' | 'fired' {
  for (let i = 0; i < maxDays; i++) {
    const r = advanceDay(s);
    if (r === 'match') return 'match';
    if (s.fired) return 'fired';
    if (s.offers.some((o) => o.day === s.day)) return 'day';
  }
  return 'day';
}

/** Se o time do usuário tiver menos de 5 jogadores, contrata stand-ins baratos. */
export function signStandIns(s: GameState) {
  const user = s.teams[s.userTeamId];
  while (user.roster.length < 5) {
    const fa = Object.values(s.players)
      .filter((p) => !p.teamId && !p.retired)
      .sort((a, b) => expectedWage(a) - expectedWage(b) || ovr(b) - ovr(a))[0];
    if (!fa) break;
    fa.teamId = user.id;
    fa.contract = { wage: expectedWage(fa), until: s.season, buyout: value(fa) };
    user.roster.push(fa.id);
    pushNews(s, `Stand-in: ${fa.nick}`, `Seu time não tinha 5 jogadores. ${fa.nick} foi contratado como stand-in até o fim da temporada.`, 'transfer');
  }
}

const MECH: (keyof Attributes)[] = ['aim', 'reflexes', 'spray', 'awp'];
const MENTAL: (keyof Attributes)[] = ['positioning', 'utility', 'gameSense', 'communication', 'clutch', 'teamwork', 'leadership', 'composure'];

function develop(s: GameState, p: PlayerRec, team: TeamRec | null) {
  const rng = gameRng(s);
  const focus = team?.training ?? 'balanced';
  const a = p.age;
  const mech = a <= 20 ? 0.018 : a <= 23 ? 0.01 : a <= 26 ? 0.002 : a <= 29 ? -0.006 : a <= 32 ? -0.015 : -0.025;
  const ment = a <= 23 ? 0.012 : a <= 27 ? 0.006 : a <= 31 ? 0.002 : -0.006;
  const fm = { balanced: [1, 1], aim: [1.6, 0.6], tactics: [0.7, 1.6], maps: [0.8, 1], rest: [0.5, 0.5] }[focus];
  const capped = ovr(p) >= p.potential;
  const playMult = team ? (team.roster.indexOf(p.id) < 5 ? 1.1 : 0.8) : 0.6;
  for (const k of MECH) {
    let d = mech * fm[0] * playMult + rng.normal() * 0.01;
    if (capped && d > 0) d = 0;
    p.attrs[k] = clamp20(p.attrs[k] + d);
  }
  for (const k of MENTAL) {
    let d = ment * fm[1] * playMult + rng.normal() * 0.01;
    if (capped && d > 0) d = 0;
    p.attrs[k] = clamp20(p.attrs[k] + d);
  }
}

export function weeklyTick(s: GameState) {
  const weekOfYear = Math.floor((s.day % 365) / 7);
  for (const t of Object.values(s.teams)) {
    const wages = t.roster.reduce((a, id) => a + (s.players[id]?.contract?.wage ?? 0), 0);
    const weeklyWages = Math.round((wages * 12) / 52);
    const sponsor = Math.round(5000 + t.reputation * t.reputation * 4.6);
    t.budget += sponsor - weeklyWages;
    if (t.id === s.userTeamId) {
      s.finances.push({ day: s.day, label: 'Patrocínios (semana)', amount: sponsor });
      s.finances.push({ day: s.day, label: 'Salários (semana)', amount: -weeklyWages });
      if (s.finances.length > 400) s.finances.splice(0, s.finances.length - 400);
    }
    if (t.training === 'maps') for (const m of MAP_POOL) t.mapSkill[m] = Math.min(20, t.mapSkill[m] + 0.06);
    for (const m of MAP_POOL) t.mapSkill[m] = Math.max(6, t.mapSkill[m] - 0.01);
  }
  for (const p of Object.values(s.players)) {
    if (p.retired) continue;
    const team = p.teamId ? s.teams[p.teamId] : null;
    develop(s, p, team);
    const rest = team?.training === 'rest' ? 20 : 8;
    p.fatigue = Math.max(0, p.fatigue - rest);
    p.morale = clamp20(p.morale + (13 - p.morale) * 0.1 + (team && team.roster.indexOf(p.id) >= 5 ? -0.3 : 0));
  }
  const user = s.teams[s.userTeamId];
  if (user.budget < 0) {
    s.board.confidence = Math.max(0, s.board.confidence - 3);
    if (weekOfYear % 4 === 0) pushNews(s, 'Diretoria preocupada com as finanças', `O clube está com saldo negativo (${money(user.budget)}). Reduza a folha salarial.`, 'board');
  }
  aiWeeklyTransfers(s);
  maybeIncomingOffer(s);
  if (s.board.confidence <= 0) {
    s.fired = true;
    pushNews(s, 'Você foi demitido', 'A diretoria perdeu a confiança no seu trabalho.', 'board');
  }
  // Aviso de contratos terminando (início de novembro)
  const doy = s.day - (s.season - 2027) * 365;
  if (doy >= 304 && doy < 311) {
    const exp = user.roster.map((id) => s.players[id]).filter((p) => p.contract && p.contract.until <= s.season);
    if (exp.length) pushNews(s, 'Contratos terminando', `Vencem em 31/12: ${exp.map((p) => p.nick).join(', ')}. Renove no perfil do jogador ou eles sairão de graça.`, 'player');
  }
}

function seasonEnd(s: GameState) {
  const year = yearOf(s.day);
  const rng = gameRng(s);
  const rank = rankOf(s, s.userTeamId);
  const ok = rank <= s.board.objective;
  pushNews(s, `Fim da temporada ${s.season}`, `Seu time terminou em ${rank}º no ranking (objetivo: top ${s.board.objective}). ${ok ? 'A diretoria está satisfeita.' : 'A diretoria esperava mais.'}`, 'board');
  s.board.confidence = Math.max(0, Math.min(100, s.board.confidence + (ok ? 15 : -15 - (rank - s.board.objective) * 3)));
  if (s.board.confidence <= 0) {
    s.fired = true;
    pushNews(s, 'Você foi demitido', 'O objetivo da temporada não foi cumprido.', 'board');
  }

  const taken = new Set(Object.values(s.players).map((p) => p.nick.toLowerCase()));
  for (const p of Object.values(s.players)) {
    if (p.retired) continue;
    p.age++;
    p.season = blankCareer();
    p.prevAttrs = { ...p.attrs };
    // Contratos que venceram
    if (p.contract && p.contract.until < year && p.teamId) {
      const team = s.teams[p.teamId];
      if (team.id !== s.userTeamId && ovr(p) >= avgOvr(s, team) - 1.5 && p.age < 32) {
        p.contract = { wage: expectedWage(p), until: year + rng.int(1, 2), buyout: Math.round((value(p) * 1.3) / 5000) * 5000 };
      } else {
        team.roster = team.roster.filter((id) => id !== p.id);
        if (team.id === s.userTeamId) pushNews(s, `Contrato de ${p.nick} terminou`, `${p.nick} agora é agente livre.`, 'transfer');
        p.teamId = null;
        p.contract = null;
      }
    }
    // Aposentadoria
    if (!p.teamId && (p.age >= 34 || (p.age >= 30 && ovr(p) < 10)) && rng.chance(0.5)) {
      p.retired = true;
      if (s.scouted[p.id]) delete s.scouted[p.id];
    }
  }
  for (let i = 0; i < 18; i++) {
    const rec = generateProspect(rng, taken, year, { minOvr: 7, maxOvr: 12 });
    s.players[rec.id] = rec;
  }
  pushNews(s, 'Novos talentos surgem', '18 jovens jogadores apareceram no cenário. Use os olheiros para encontrar joias.', 'scout');
  s.season = year;
  s.tournaments = [...s.tournaments.filter((t) => t.status !== 'done' || t.startDay > s.day - 400), ...createSeasonCalendar(s, year)];
  s.board.objective = Math.max(1, Math.min(16, boardObjectiveFromRank(s)));
  ensureFullRosters(s);
  signStandIns(s);
}

function boardObjectiveFromRank(s: GameState): number {
  const r = currentRanking(s).findIndex((x) => x.teamId === s.userTeamId) + 1;
  return Math.min(boardObjective(s), r + 2);
}

export function avgOvr(s: GameState, t: TeamRec): number {
  const ps = t.roster.slice(0, 5).map((id) => s.players[id]).filter(Boolean);
  return ps.reduce((a, p) => a + ovr(p), 0) / Math.max(1, ps.length);
}
