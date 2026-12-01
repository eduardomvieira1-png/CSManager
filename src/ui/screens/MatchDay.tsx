import { useState } from 'react';
import { MAP_POOL, type PlayerMapStats, type SeriesResult } from '../../engine/types';
import { adr, kast, mergeStats, rating } from '../../engine/stats';
import { applySeries, avgOvr, runSeries, userMatchToday } from '../../game/sim';
import type { GameState } from '../../game/types';
import { ROLE_LABELS } from '../../game/util';
import { OvrCell, TeamTag } from '../components';
import { Replay } from '../replay/Replay';
import { mutate } from '../store';

function StatsTable({ s, stats, teamIds }: { s: GameState; stats: PlayerMapStats[]; teamIds: [string, string] }) {
  return (
    <div className="tablewrap">
      <table>
        <thead><tr><th>Jogador</th><th className="num">K</th><th className="num">D</th><th className="num">+/-</th><th className="num">ADR</th><th className="num">KAST</th><th className="num">FK</th><th className="num">Clutch</th><th className="num">Rating</th></tr></thead>
        <tbody>
          {teamIds.map((tid) => [
            <tr key={tid}><td colSpan={9} style={{ paddingTop: 12 }}><b><TeamTag s={s} id={tid} full /></b></td></tr>,
            ...stats.filter((x) => x.teamId === tid).sort((a, b) => rating(b) - rating(a)).map((x) => {
              const r = rating(x);
              return (
                <tr key={x.playerId}>
                  <td>{x.nick}</td><td className="num">{x.kills}</td><td className="num">{x.deaths}</td>
                  <td className={`num ${x.kills >= x.deaths ? 'good' : 'bad'}`}>{x.kills - x.deaths > 0 ? '+' : ''}{x.kills - x.deaths}</td>
                  <td className="num">{adr(x).toFixed(1)}</td><td className="num">{kast(x).toFixed(0)}%</td><td className="num">{x.firstKills}</td>
                  <td className="num">{x.clutchesWon}/{x.clutchesPlayed}</td>
                  <td className={`num ${r >= 1.15 ? 'good' : r < 0.9 ? 'bad' : ''}`}><b>{r.toFixed(2)}</b></td>
                </tr>
              );
            }),
          ])}
        </tbody>
      </table>
    </div>
  );
}

export function SeriesSummary({ s, series }: { s: GameState; series: SeriesResult }) {
  const [tab, setTab] = useState(-1);
  const ids: [string, string] = [series.teamA, series.teamB];
  const stats = tab < 0 ? mergeStats(series.maps.flatMap((m) => m.stats)) : series.maps[tab].stats;
  return (
    <div className="panel">
      <div className="spread">
        <h1><TeamTag s={s} id={series.teamA} full /> {series.mapsA} : {series.mapsB} <TeamTag s={s} id={series.teamB} full /></h1>
        <span className="muted">Vitória de {s.teams[series.winnerId].name}</span>
      </div>
      <div className="muted small" style={{ margin: '6px 0 12px' }}>
        Veto: {series.veto.map((v) => `${v.teamId ? s.teams[v.teamId].tag : ''} ${v.action === 'ban' ? 'baniu' : v.action === 'pick' ? 'escolheu' : 'decisivo:'} ${v.map}`).join(' · ')}
      </div>
      <div className="tabs">
        <button className={tab < 0 ? 'on' : ''} onClick={() => setTab(-1)}>Série</button>
        {series.maps.map((m, i) => (
          <button key={i} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>{m.map} {m.scoreA}-{m.scoreB}{m.overtimes ? ' (OT)' : ''}</button>
        ))}
      </div>
      <StatsTable s={s} stats={stats} teamIds={ids} />
    </div>
  );
}

export function MatchDay({ s, done }: { s: GameState; done: () => void }) {
  const m = userMatchToday(s);
  const [view, setView] = useState<'pre' | 'replay' | 'result'>(m ? 'pre' : 'result');
  const last = s.lastSeries;

  if (view === 'pre' && m) {
    const a = s.teams[m.teamA];
    const b = s.teams[m.teamB];
    const t = s.tournaments.find((x) => x.id === m.tournamentId);
    const play = (watch: boolean) => {
      mutate((st) => {
        const mm = userMatchToday(st)!;
        const series = runSeries(st, mm);
        applySeries(st, mm, series);
        st.lastSeries = { matchId: mm.id, series };
      });
      setView(watch ? 'replay' : 'result');
    };
    return (
      <div className="grid">
        <div className="muted">{t?.name} · {m.stage} · MD{m.bestOf}</div>
        <div className="grid g2">
          {[a, b].map((team) => (
            <div key={team.id} className="panel">
              <h1><TeamTag s={s} id={team.id} full /></h1>
              <div className="muted small" style={{ margin: '4px 0 10px' }}>Nível médio {avgOvr(s, team).toFixed(1)} · reputação {team.reputation}</div>
              <table>
                <tbody>
                  {team.roster.slice(0, 5).map((id) => {
                    const p = s.players[id];
                    return (
                      <tr key={id}>
                        <td><b>{p.nick}</b>{p.isIgl ? <span className="muted small"> IGL</span> : ''}</td>
                        <td className="muted">{ROLE_LABELS[p.role]}</td>
                        <td><OvrCell s={s} p={p} /></td>
                        <td className="num muted small">{p.recent.length ? (p.recent.reduce((x, y) => x + y, 0) / p.recent.length).toFixed(2) : ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
        <div className="panel">
          <h3>Força nos mapas</h3>
          <table style={{ marginTop: 6 }}>
            <thead><tr><th>Mapa</th><th className="num">{a.tag}</th><th className="num">{b.tag}</th></tr></thead>
            <tbody>
              {MAP_POOL.map((mp) => (
                <tr key={mp}>
                  <td>{mp}</td>
                  <td className={`num ${a.mapSkill[mp] > b.mapSkill[mp] + 0.5 ? 'good' : ''}`}>{a.mapSkill[mp].toFixed(1)}</td>
                  <td className={`num ${b.mapSkill[mp] > a.mapSkill[mp] + 0.5 ? 'good' : ''}`}>{b.mapSkill[mp].toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row">
          <button className="btn primary" onClick={() => play(true)}>Assistir partida (2D)</button>
          <button className="btn" onClick={() => play(false)}>Simular resultado</button>
          <span className="muted small">Ajuste táticas e escalação antes de começar.</span>
        </div>
      </div>
    );
  }

  if (!last) return <p className="muted">Nenhuma partida recente.</p>;
  const ta = s.teams[last.series.teamA];
  const tb = s.teams[last.series.teamB];
  if (view === 'replay') {
    return (
      <Replay
        series={last.series}
        teams={[
          { id: ta.id, tag: ta.tag, name: ta.name, color: ta.color },
          { id: tb.id, tag: tb.tag, name: tb.name, color: tb.color },
        ]}
        onClose={() => setView('result')}
      />
    );
  }
  return (
    <div className="grid">
      <SeriesSummary s={s} series={last.series} />
      <div className="row">
        <button className="btn primary" onClick={done}>Continuar</button>
        <button className="btn" onClick={() => setView('replay')}>Rever em 2D</button>
      </div>
    </div>
  );
}

