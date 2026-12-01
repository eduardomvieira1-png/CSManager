import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoundSummary, SeriesResult } from '../../engine/types';
import { LAYOUTS, type Pt } from './maps2d';
import { buildTimeline, posAt, type RoundTimeline } from './timeline';

interface TeamInfo {
  id: string;
  tag: string;
  name: string;
  color: string;
}

const REASON: Record<RoundSummary['reason'], string> = {
  elimination: 'eliminação', bomb: 'bomba explodiu', defuse: 'bomba desarmada', time: 'tempo esgotado',
};
const BUY: Record<string, string> = { pistol: 'Pistol', eco: 'Eco', force: 'Force', full: 'Full buy' };

function css(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#fff';
}

export function Replay({ series, teams, onClose }: { series: SeriesResult; teams: [TeamInfo, TeamInfo]; onClose: () => void }) {
  const [mapIdx, setMapIdx] = useState(0);
  const [roundIdx, setRoundIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(2);
  const [t, setT] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const map = series.maps[mapIdx];
  const round = map.rounds[roundIdx];

  const nicks = useMemo<[string[], string[]]>(() => [
    map.stats.filter((s) => s.teamId === series.teamA).map((s) => s.nick),
    map.stats.filter((s) => s.teamId === series.teamB).map((s) => s.nick),
  ], [map, series]);
  const tl: RoundTimeline = useMemo(() => buildTimeline(map.map, round, nicks), [map, round, nicks]);

  // Animação
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * speed;
      last = now;
      setT((x) => x + dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  // Avança de round automaticamente
  useEffect(() => {
    if (t < tl.end + 1.3) return;
    if (roundIdx < map.rounds.length - 1) {
      setRoundIdx(roundIdx + 1);
      setT(0);
    } else if (mapIdx < series.maps.length - 1) {
      setPlaying(false);
    } else {
      setPlaying(false);
    }
  }, [t, tl.end, roundIdx, map.rounds.length, mapIdx, series.maps.length]);

  // Desenho
  useEffect(() => {
    const cv = canvasRef.current;
    const box = boxRef.current;
    if (!cv || !box) return;
    const size = Math.min(box.clientWidth, Math.max(380, window.innerHeight - 330));
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(size * dpr)) {
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
      cv.style.width = `${size}px`;
      cv.style.height = `${size}px`;
    }
    const g = cv.getContext('2d')!;
    const k = (size * dpr) / 1000;
    g.setTransform(k, 0, 0, k, 0, 0);
    const L = LAYOUTS[map.map];
    const cT = css('--t');
    const cCT = css('--ct');
    g.fillStyle = '#12161b';
    g.fillRect(0, 0, 1000, 1000);
    const routes = [L.tA, L.tB, L.tMid, L.ctA, L.ctB, L.ctMid, ...(L.extra ?? [])];
    const stroke = (w: number, c: string) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (const r of routes) {
        g.beginPath();
        r.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
        g.stroke();
      }
    };
    stroke(62, '#2c343f');
    stroke(50, '#1f262f');
    const area = (p: Pt, r: number, fill: string, edge: string, label: string, lc: string) => {
      g.beginPath();
      g.arc(p[0], p[1], r, 0, Math.PI * 2);
      g.fillStyle = fill;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = edge;
      g.stroke();
      g.fillStyle = lc;
      g.font = 'bold 34px Segoe UI, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(label, p[0], p[1] - r - 22);
    };
    area(L.A, 80, '#2a1f12', round.site === 'A' ? '#f08a24' : '#5a3d1c', 'A', '#f08a24');
    area(L.B, 80, '#2a1f12', round.site === 'B' ? '#f08a24' : '#5a3d1c', 'B', '#f08a24');
    area(L.ts, 50, '#2b2414', '#5b4321', 'TR', cT);
    area(L.cs, 50, '#152431', '#24435f', 'CT', cCT);
    g.font = '20px Segoe UI, sans-serif';
    g.fillStyle = '#4e5864';
    for (const [txt, p] of L.labels ?? []) g.fillText(txt, p[0], p[1]);

    // Bomba
    if (tl.plantAt !== null && t >= tl.plantAt && tl.bombPos) {
      const blink = Math.floor(t * 3) % 2 === 0;
      g.beginPath();
      g.arc(tl.bombPos[0], tl.bombPos[1], 13, 0, Math.PI * 2);
      g.fillStyle = blink ? '#ff3b30' : '#7a1a15';
      g.fill();
    }
    // Disparos
    for (const te of tl.events) {
      if (te.ev.kind !== 'kill' || t < te.t || t > te.t + 0.45) continue;
      const ev = te.ev;
      const killer = tl.actors.find((a) => a.nick === ev.killer);
      const victim = tl.actors.find((a) => a.nick === ev.victim);
      if (!killer || !victim) continue;
      const a = posAt(killer, te.t);
      const b = posAt(victim, te.t);
      g.globalAlpha = 1 - (t - te.t) / 0.45;
      g.strokeStyle = killer.side === 'T' ? '#ffd27a' : '#bfe3ff';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.stroke();
      g.globalAlpha = 1;
    }
    // Jogadores
    g.textAlign = 'center';
    for (const a of tl.actors) {
      const p = posAt(a, t);
      const dead = a.deathAt !== null && t >= a.deathAt;
      const col = a.side === 'T' ? cT : cCT;
      if (dead) {
        g.strokeStyle = '#6b7480';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(p[0] - 11, p[1] - 11);
        g.lineTo(p[0] + 11, p[1] + 11);
        g.moveTo(p[0] + 11, p[1] - 11);
        g.lineTo(p[0] - 11, p[1] + 11);
        g.stroke();
        g.fillStyle = '#58616c';
      } else {
        g.beginPath();
        g.arc(p[0], p[1], 15, 0, Math.PI * 2);
        g.fillStyle = col;
        g.fill();
        g.lineWidth = 4;
        g.strokeStyle = '#0b0d10';
        g.stroke();
        g.fillStyle = '#e8ebef';
      }
      g.font = 'bold 19px Segoe UI, sans-serif';
      g.fillText(a.nick, p[0], p[1] - 26);
    }
    // Fim do round
    if (t >= tl.end) {
      const win = round.winnerTeamId === series.teamA ? teams[0] : teams[1];
      g.fillStyle = 'rgba(8,10,13,0.82)';
      g.fillRect(0, 430, 1000, 140);
      g.fillStyle = round.winnerSide === 'T' ? cT : cCT;
      g.font = 'bold 46px Segoe UI, sans-serif';
      g.fillText(`${win.tag} vence o round`, 500, 485);
      g.fillStyle = '#c4cbd4';
      g.font = '26px Segoe UI, sans-serif';
      g.fillText(REASON[round.reason], 500, 535);
    }
  });

  const prevScore = roundIdx > 0 ? map.rounds[roundIdx - 1].scoreAfter : [0, 0];
  const score = t >= tl.end ? round.scoreAfter : prevScore;
  const sideOf = (idx: 0 | 1) => {
    const n = nicks[idx][0];
    return round.sides[n] ?? 'T';
  };
  const clock = tl.plantAt !== null && t >= tl.plantAt
    ? `💣 ${Math.max(0, Math.ceil(40 - (t - tl.plantAt) * 7))}s`
    : (() => {
      const left = Math.max(0, Math.round(115 - Math.max(0, t - 1.2) * 8));
      return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    })();

  // Placar individual até o momento
  const board = useMemo(() => {
    const kd = new Map<string, [number, number]>();
    for (const n of [...nicks[0], ...nicks[1]]) kd.set(n, [0, 0]);
    const count = (ev: RoundSummary['events'][number]) => {
      if (ev.kind !== 'kill') return;
      kd.get(ev.killer)![0]++;
      kd.get(ev.victim)![1]++;
    };
    map.rounds.slice(0, roundIdx).forEach((r) => r.events.forEach(count));
    tl.events.filter((e) => e.t <= t).forEach((e) => count(e.ev));
    return kd;
  }, [map, roundIdx, tl, t, nicks]);

  const feed = tl.events.filter((e) => e.t <= t).slice(-7);
  const go = (ri: number) => {
    setRoundIdx(Math.max(0, Math.min(map.rounds.length - 1, ri)));
    setT(0);
  };

  return (
    <div>
      <div className="spread" style={{ marginBottom: 10 }}>
        <div className="row">
          {series.maps.map((m, i) => (
            <button key={i} className={`btn small ${i === mapIdx ? 'primary' : ''}`} onClick={() => { setMapIdx(i); setRoundIdx(0); setT(0); setPlaying(true); }}>
              Mapa {i + 1}: {m.map}
            </button>
          ))}
        </div>
        <button className="btn" onClick={onClose}>Ver resultado ›</button>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) 300px', alignItems: 'start' }}>
        <div className="panel" style={{ padding: 10 }}>
          <div className="spread" style={{ padding: '4px 8px 10px' }}>
            <div className="row">
              <span className={`pill ${sideOf(0) === 'T' ? 't' : 'ct'}`}>{sideOf(0) === 'T' ? 'TR' : 'CT'}</span>
              <b style={{ color: teams[0].color }}>{teams[0].tag}</b>
              <span className="big">{score[0]}</span>
              <span className="muted">:</span>
              <span className="big">{score[1]}</span>
              <b style={{ color: teams[1].color }}>{teams[1].tag}</b>
              <span className={`pill ${sideOf(1) === 'T' ? 't' : 'ct'}`}>{sideOf(1) === 'T' ? 'TR' : 'CT'}</span>
            </div>
            <div className="row muted">
              <span>{map.map} · Round {round.number}</span>
              <b style={{ color: '#e8ebef', minWidth: 60, textAlign: 'right' }}>{clock}</b>
            </div>
          </div>
          <div ref={boxRef} style={{ display: 'grid', placeItems: 'center' }}>
            <canvas ref={canvasRef} style={{ borderRadius: 8 }} />
          </div>
          <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
            <div className="row">
              <button className="btn small" onClick={() => go(roundIdx - 1)}>◀ Round</button>
              <button className="btn small primary" onClick={() => setPlaying(!playing)}>{playing ? 'Pausar' : 'Continuar'}</button>
              <button className="btn small" onClick={() => go(roundIdx + 1)}>Round ▶</button>
              <button className="btn small" onClick={() => { setRoundIdx(map.rounds.length - 1); setT(tl.end + 0.1); setPlaying(false); }}>Fim do mapa ⏭</button>
            </div>
            <div className="row">
              <span className="muted small">Velocidade</span>
              {[1, 2, 4, 8].map((x) => (
                <button key={x} className={`btn small ${speed === x ? 'primary' : ''}`} onClick={() => setSpeed(x)}>{x}x</button>
              ))}
            </div>
          </div>
          <div className="row" style={{ marginTop: 10, gap: 3 }}>
            {map.rounds.map((r, i) => (
              <button
                key={i}
                title={`R${r.number}: ${r.winnerTeamId === series.teamA ? teams[0].tag : teams[1].tag} (${REASON[r.reason]})`}
                onClick={() => go(i)}
                style={{
                  width: 18, height: 22, border: i === roundIdx ? '2px solid #fff' : '1px solid #2a313b', borderRadius: 3, padding: 0,
                  background: i > roundIdx || (i === roundIdx && t < tl.end) ? '#1e232b' : r.winnerTeamId === series.teamA ? teams[0].color : teams[1].color,
                  opacity: i > roundIdx ? 0.5 : 1,
                }}
              />
            ))}
          </div>
        </div>
        <div className="grid">
          <div className="panel">
            <h3>Compras</h3>
            <p className="small" style={{ margin: '6px 0 0' }}>
              <span className="pill t">TR</span> {BUY[round.buyT]} · <span className="pill ct">CT</span> {BUY[round.buyCT]}
            </p>
          </div>
          <div className="panel" style={{ minHeight: 210 }}>
            <h3 style={{ marginBottom: 6 }}>Kill feed</h3>
            {feed.map((e, i) => (
              <div key={i} className="small" style={{ padding: '3px 0' }}>
                {e.ev.kind === 'kill' && (
                  <>
                    <b style={{ color: round.sides[e.ev.killer] === 'T' ? 'var(--t)' : 'var(--ct)' }}>{e.ev.killer}</b>
                    <span className="muted"> [{e.ev.weapon}{e.ev.headshot ? ' ⌖' : ''}] </span>
                    <b style={{ color: round.sides[e.ev.victim] === 'T' ? 'var(--t)' : 'var(--ct)' }}>{e.ev.victim}</b>
                  </>
                )}
                {e.ev.kind === 'plant' && <span className="warn">💣 {e.ev.player} plantou no {e.ev.site}</span>}
                {e.ev.kind === 'defuse' && <span style={{ color: 'var(--ct)' }}>✂ {e.ev.player} desarmou</span>}
                {e.ev.kind === 'save' && <span className="muted">{e.ev.side === 'T' ? 'TR' : 'CT'} salvam as armas</span>}
                {e.ev.kind === 'info' && <span className="muted">{e.ev.text}</span>}
              </div>
            ))}
          </div>
          {[0, 1].map((idx) => (
            <div key={idx} className="panel">
              <h3 style={{ color: teams[idx].color, marginBottom: 6 }}>{teams[idx].name}</h3>
              {nicks[idx].map((n) => {
                const [k, d] = board.get(n)!;
                const dead = tl.actors.find((a) => a.nick === n)?.deathAt;
                const isDead = dead != null && t >= dead;
                return (
                  <div key={n} className="spread small" style={{ padding: '2px 0', opacity: isDead ? 0.45 : 1 }}>
                    <span>{n}</span>
                    <span className="muted">{k} / {d}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
