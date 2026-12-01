import { currentRanking, rankingPoints } from '../../game/calendar';
import { avgOvr, nextUserMatch } from '../../game/sim';
import type { GameState } from '../../game/types';
import { fmtDate, fmtShort, money } from '../../game/util';
import { TeamTag } from '../components';
import { mutate } from '../store';

export function Home({ s, go }: { s: GameState; go: (v: string) => void }) {
  const user = s.teams[s.userTeamId];
  const next = nextUserMatch(s);
  const rank = currentRanking(s);
  const myRank = rank.findIndex((r) => r.teamId === s.userTeamId) + 1;
  const upcoming = s.tournaments.filter((t) => t.status !== 'done').sort((a, b) => a.startDay - b.startDay).slice(0, 4);
  const unread = s.news.filter((n) => !n.read).length;

  return (
    <div className="grid g-main" style={{ alignItems: 'start' }}>
      <div className="grid">
        <div className="panel">
          <div className="spread">
            <div>
              <h3>Próxima partida</h3>
              {next ? (
                <>
                  <h1 style={{ marginTop: 6 }}>
                    <TeamTag s={s} id={next.teamA} full /> <span className="muted">vs</span> <TeamTag s={s} id={next.teamB} full />
                  </h1>
                  <div className="muted" style={{ marginTop: 4 }}>
                    {s.tournaments.find((t) => t.id === next.tournamentId)?.name} · {next.stage} · MD{next.bestOf} · {fmtDate(next.day)}
                  </div>
                </>
              ) : (
                <p className="muted">Nenhuma partida marcada. O próximo campeonato começa em {upcoming[0] ? fmtShort(upcoming[0].startDay) : '—'}.</p>
              )}
            </div>
          </div>
        </div>
        <div className="panel">
          <div className="spread" style={{ marginBottom: 6 }}>
            <h2>Caixa de entrada {unread > 0 && <span className="pill">{unread} novas</span>}</h2>
            <button className="btn small" onClick={() => mutate((st) => st.news.forEach((n) => (n.read = true)))}>Marcar como lidas</button>
          </div>
          {s.news.slice(0, 25).map((n) => (
            <div key={n.id} className="news" style={{ opacity: n.read ? 0.65 : 1 }}>
              <div className="spread">
                <span className="h">{n.title}</span>
                <span className="muted small">{fmtShort(n.day)}</span>
              </div>
              <div className="muted">{n.body}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="grid" style={{ alignContent: 'start' }}>
        <div className="panel">
          <h3>Seu time</h3>
          <h2 style={{ margin: '6px 0' }}><TeamTag s={s} id={user.id} full /></h2>
          <div className="grid g2" style={{ gap: 8 }}>
            <div><div className="muted small">Ranking</div><div className="big">#{myRank}</div></div>
            <div><div className="muted small">Objetivo</div><div className="big">top {s.board.objective}</div></div>
            <div><div className="muted small">Caixa</div><b>{money(user.budget)}</b></div>
            <div><div className="muted small">Nível médio</div><b>{avgOvr(s, user).toFixed(1)}</b></div>
          </div>
          <div style={{ marginTop: 12 }}>
            <div className="spread small"><span className="muted">Confiança da diretoria</span><b>{Math.round(s.board.confidence)}%</b></div>
            <div className="bar" style={{ marginTop: 4 }}><i style={{ width: `${s.board.confidence}%`, background: s.board.confidence < 30 ? 'var(--bad)' : 'var(--accent)' }} /></div>
          </div>
        </div>
        <div className="panel">
          <div className="spread"><h3>Ranking mundial</h3><button className="btn small" onClick={() => go('competitions')}>Ver tudo</button></div>
          <table style={{ marginTop: 6 }}>
            <tbody>
              {rank.slice(0, 10).map((r, i) => (
                <tr key={r.teamId} className={r.teamId === s.userTeamId ? 'me' : ''}>
                  <td className="num" style={{ width: 28 }}>{i + 1}</td>
                  <td><TeamTag s={s} id={r.teamId} full /></td>
                  <td className="num muted">{rankingPoints(s, r.teamId)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel">
          <h3>Calendário</h3>
          {upcoming.map((t) => (
            <div key={t.id} className="spread small" style={{ padding: '5px 0' }}>
              <span>{t.name} <span className="pill">{t.tier === 'major' ? 'Major' : `Tier ${t.tier}`}</span></span>
              <span className="muted">{t.status === 'running' ? 'em andamento' : fmtShort(t.startDay)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
