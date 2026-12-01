import { useSyncExternalStore } from 'react';
import type { GameState } from '../game/types';

const KEY = 'csmanager-save-v1';
let state: GameState | null = null;
let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version++;
  listeners.forEach((l) => l());
}

export function loadSaved(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as GameState) : null;
  } catch {
    return null;
  }
}

export function hasSave(): boolean {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

export function persist() {
  if (!state) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* armazenamento indisponível: o jogo continua sem salvar */
  }
}

export function setGame(s: GameState | null) {
  state = s;
  persist();
  emit();
}

/** Altera o estado do jogo, salva e redesenha a interface. */
export function mutate<T>(fn: (s: GameState) => T): T {
  if (!state) throw new Error('Sem jogo carregado');
  const r = fn(state);
  persist();
  emit();
  return r;
}

export function useGame(): GameState | null {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );
  return state;
}

export function exportSave(): string {
  return JSON.stringify(state);
}
