import { useEffect, useState } from 'react';
import { TEAMS } from '../data/teams';
import { newGame } from '../game/init';
import { advanceUntilEvent, userMatchToday } from '../game/sim';
import type { GameState } from '../game/types';
import { fmtDate, money, ovr } from '../game/util';
import { PlayerModal, Stars } from './components';
import { Competitions } from './screens/Competitions';
import { Finances } from './screens/Finances';
import { Home } from './screens/Home';
import { Market } from './screens/Market';
import { MatchDay } from './screens/MatchDay';
import { Squad } from './screens/Squad';
import { Tactics } from './screens/Tactics';
import { exportSave, hasSave, loadSaved, mutate, setGame, useGame } from './store';

type View = 'home' | 'squad' | 'tactics' | 'market' | 'competitions' | 'finances' | 'match';

function Menu() {
  const [teamId, setTeamId] = useState('furia');
  const [name, setName] = useState('Técnico');
  const [err, setErr] = useState('');
  const importFile = async (f: File) => {
    try {
      const s = JSON.parse(await f.text()) as GameState;
      if (!s.teams || !s.players) throw new Error();
      setGame(s);
    } catch {
      setErr('Arquivo de save inválido.');
    }
  };
  return (
    <div className="menu">
      <div className="box">
        <h1 style={{ fontSize: 44, color: 'var(--accent)' }}>CS Manager</h1>
        <p className="muted" style={{ marginTop: 4 }}>Gerencie uma organização de Counter-Strike: elenco, táticas, mercado e campeonatos.</p>
        {hasSave() && (
          <div className="panel" style={{ margin: '16px 0' }}>
            <div className="spread">
              <span>Existe um jogo salvo neste computador.</span>
              <button className="btn primary" onClick={() => setGame(loadSaved())}>Continuar carreira</button>
            </div>
          </div>
        )}
        <div className="panel" style={{ marginTop: 16 }}>
          <h2>Nova carreira</h2>
          <div className="row" style={{ margin: '12px 0' }}>
            <label>Seu nome <input value={name} onChange={(e) => setName(e.target.value)} /></label>
          </div>
          <div className="teampick">
            {TEAMS.map((t) => {
              const o = t.players.reduce((a, p) => a + ovr({ ...p } as never), 0) / 5;
              return (
                <button key={t.id} className={teamId === t.id ? 'on' : ''} onClick={() => setTeamId(t.id)}>
                  <b>{t.name}</b>
                  <div><Stars v={o} /></div>
                  <div className="muted small">{t.players.map((p) => p.nick).join(', ')}</div>
                </button>
              );
            })}
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn primary" onClick={() => setGame(newGame(teamId, name || 'Técnico'))}>Começar</button>
            <label className="btn">
              Importar save
              <input type="file" accept=".json" hidden onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
            </label>
            {err && <span className="bad">{err}</span>}
          </div>
          <p className="muted small" style={{ marginTop: 12 }}>Elencos e atributos aproximados (base inicial de 2027). Campeonatos e nomes de eventos são fictícios.</p>
        </div>
      </div>
    </div>
  );
}

export function App() {
  const s = useGame();
  const [view, setView] = useState<View>('home');
  const [player, setPlayer] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(''), 3800);
    return () => clearTimeout(id);
  }, [msg]);

  if (!s) return <Menu />;
  const user = s.teams[s.userTeamId];
  const matchToday = !!userMatchToday(s);
  const unread = s.news.filter((n) => !n.read).length;

  const proceed = () => {
    if (s.fired) return;
    if (matchToday) {
      setView('match');
      return;
    }
    setBusy(true);
    setTimeout(() => {
      const r = mutate((st) => advanceUntilEvent(st));
      setBusy(false);
      if (r === 'match') setView('match');
      else setView('home');
    }, 10);
  };

  const download = () => {
    const blob = new Blob([exportSave()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `csmanager-${user.tag}-${s.season}.json`;
    a.click();
  };

  const nav: [View, string, number?][] = [
    ['home', 'Início', unread],
    ['squad', 'Elenco'],
    ['tactics', 'Táticas e treino'],
    ['market', 'Mercado', s.offers.length],
    ['competitions', 'Competições'],
    ['finances', 'Finanças'],
    ['match', 'Partida'],
  ];

  return (
    <div className="app">
      <div className="top">
        <div className="brand">CS MANAGER</div>
        <div className="info">
          <span><b>{fmtDate(s.day)}</b></span>
          <span>{user.name}</span>
          <span>Caixa <b>{money(user.budget)}</b></span>
          <span>Temporada <b>{s.season}</b></span>
        </div>
        <button className="btn primary" disabled={busy || !!s.fired} onClick={proceed}>
          {busy ? 'Simulando…' : matchToday ? 'Ir para a partida ›' : 'Continuar ›'}
        </button>
      </div>
      <div className="side">
        {nav.map(([k, label, badge]) => (
          <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>
            <span>{label}</span>
            {badge ? <span className="badge">{badge}</span> : null}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button onClick={download}>Exportar save</button>
        <button onClick={() => setGame(null)}>Menu principal</button>
      </div>
      <div className="main">
        {s.fired && <div className="panel bad" style={{ marginBottom: 16 }}>Você foi demitido. Volte ao menu principal para começar uma nova carreira.</div>}
        {view === 'home' && <Home s={s} go={(v) => setView(v as View)} />}
        {view === 'squad' && <Squad s={s} open={setPlayer} />}
        {view === 'tactics' && <Tactics s={s} />}
        {view === 'market' && <Market s={s} open={setPlayer} toast={setMsg} />}
        {view === 'competitions' && <Competitions s={s} />}
        {view === 'finances' && <Finances s={s} />}
        {view === 'match' && <MatchDay key={s.day} s={s} done={() => setView('home')} />}
      </div>
      {player && <PlayerModal key={player} s={s} id={player} onClose={() => setPlayer(null)} toast={setMsg} />}
      {msg && <div className="toast">{msg}</div>}
    </div>
  );
}
