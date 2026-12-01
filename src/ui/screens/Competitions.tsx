import { useState } from 'react';
import { currentRanking, placeLabel, prizeFor } from '../../game/calendar';
import { avgOvr } from '../../game/sim';
import type { GameState, Match, Tournament } from '../../game/types';
import { fmtShort, money } from '../../game/util';
import { TeamTag } from '../components';

function MatchRow({ s, m }: { s: GameState; m: Match }) {
  const r = m.result;
  const mine = m.teamA === s.userTeamId || m.teamB === s.userTeamId;
  const w = (id: string) => (r && r.winnerId === id ? { fontWeight: 700 } : { color: r ? 'var(--muted)' : undefined });
  return (
    <tr className={mine ? 'me' : ''}>
      <td className="muted small">{fmtShort(m.day)}</td>
      <td style={w(m.teamA)}><TeamTag s={s} id={m.teamA} full /></td>
      <td className="num"><b>{r ? `${r.mapsA} : ${r.mapsB}` : `MD${m.bestOf}`}</b></td>
      <td style={w(m.teamB)}><TeamTag s={s} id={m.teamB} full /></td>
      <td className="muted small">{r ? r.maps.map((x) => `${x.map} ${x.scoreA}-${x.scoreB}`).join(' · ') : ''}</td>
    </tr>
  );
}

function TournamentView({ s, t }: { s: GameState; t: Tournament }) {
  const stages = [...new Set(t.matches.map((m) => m.stage))];
  const placements = Object.entries(t.placements).sort((a, b) => a[1] - b[1]);
  return (
    <div className="grid g-main">
      <div className="panel tablewrap">
        {!t.matches.length && <p className="muted">Começa em {fmtShort(t.startDay)}. {t.format === 'swiss' ? 'Os 16 melhores do ranking jogam o suíço (3 vitórias classificam, 3 derrotas eliminam) e 8 vão aos playoffs.' : 'Os 8 melhores do ranking jogam mata-mata em MD3.'}</p>}
        {stages.reverse().map((st) => (
          <div key={st} style={{ marginBottom: 14 }}>
            <h3 style={{ marginBottom: 4 }}>{st}</h3>
            <table><tbody>{t.matches.filter((m) => m.stage === st).map((m) => <MatchRow key={m.id} s={s} m={m} />)}</tbody></table>
          </div>
        ))}
      </div>
      <div className="grid" style={{ alignContent: 'start' }}>
        {t.format === 'swiss' && t.teams.length > 0 && (
          <div className="panel">
            <h3>Suíço</h3>
            <table style={{ marginTop: 6 }}>
              <tbody>
                {[...t.teams].sort((a, b) => t.records[b][0] - t.records[a][0] || t.records[a][1] - t.records[b][1]).map((id) => (
                  <tr key={id} className={id === s.userTeamId ? 'me' : ''}>
                    <td><TeamTag s={s} id={id} full /></td>
                    <td className={`num ${t.records[id][0] === 3 ? 'good' : t.records[id][1] === 3 ? 'bad' : ''}`}>{t.records[id][0]}-{t.records[id][1]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="panel">
          <h3>Premiação</h3>
          {placements.length ? (
            <table style={{ marginTop: 6 }}>
              <tbody>
                {placements.map(([id, p]) => (
                  <tr key={id} className={id === s.userTeamId ? 'me' : ''}>
                    <td>{placeLabel(p)}</td><td><TeamTag s={s} id={id} /></td><td className="num">{money(prizeFor(t, p))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted small">Total: {money(t.prizes.reduce((a, b) => a + b, 0))} · campeão leva {money(t.prizes[0])}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function Competitions({ s }: { s: GameState }) {
  const season = s.tournaments.filter((t) => t.id.startsWith(String(s.season)));
  const running = season.find((t) => t.status === 'running') ?? season.find((t) => t.status === 'upcoming') ?? season[season.length - 1];
  const [sel, setSel] = useState<string>(running?.id ?? 'ranking');
  const t = s.tournaments.find((x) => x.id === sel);
  const rank = currentRanking(s);

  return (
    <div className="grid">
      <h1>Competições</h1>
      <div className="tabs">
        <button className={sel === 'ranking' ? 'on' : ''} onClick={() => setSel('ranking')}>Ranking</button>
        {season.map((x) => (
          <button key={x.id} className={sel === x.id ? 'on' : ''} onClick={() => setSel(x.id)}>
            {x.name.replace(` ${s.season}`, '')} {x.status === 'running' ? '●' : x.status === 'done' ? '✓' : ''}
          </button>
        ))}
      </div>
      {sel === 'ranking' && (
        <div className="panel tablewrap">
          <table>
            <thead><tr><th className="num">#</th><th>Time</th><th className="num">Pontos</th><th className="num">Nível médio</th><th className="num">Reputação</th></tr></thead>
            <tbody>
              {rank.map((r, i) => (
                <tr key={r.teamId} className={r.teamId === s.userTeamId ? 'me' : ''}>
                  <td className="num">{i + 1}</td><td><TeamTag s={s} id={r.teamId} full /></td><td className="num">{r.points}</td>
                  <td className="num">{avgOvr(s, s.teams[r.teamId]).toFixed(1)}</td><td className="num">{s.teams[r.teamId].reputation}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">Pontos por colocação em campeonatos. Valem integralmente por 6 meses e caem a zero em 1 ano. O ranking define os convites.</p>
        </div>
      )}
      {t && (
        <>
          <div className="muted">{t.tier === 'major' ? 'Major' : `Tier ${t.tier}`} · {t.format === 'swiss' ? 'Suíço + playoffs' : 'Mata-mata com 8'} · início {fmtShort(t.startDay)} · premiação {money(t.prizes.reduce((a, b) => a + b, 0))}</div>
          <TournamentView s={s} t={t} />
        </>
      )}
      {s.history.length > 0 && sel === 'ranking' && (
        <div className="panel">
          <h2>Histórico</h2>
          <table style={{ marginTop: 6 }}>
            <tbody>
              {[...s.history].reverse().map((h, i) => (
                <tr key={i}><td>{h.tournament}</td><td><TeamTag s={s} id={h.winner} full /></td><td className="muted">{h.userPlace ? `Você: ${placeLabel(h.userPlace)}` : 'Você não participou'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
