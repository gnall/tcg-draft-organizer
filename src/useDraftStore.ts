import { useCallback, useEffect, useReducer } from 'react';
import { validateDraft } from './lib/backup';
import { createDraft } from './lib/draft';
import type { Draft } from './lib/types';

const STORAGE_KEY = 'tcg-draft-organizer:v1';
const MAX_UNDO = 50;

interface StoreState {
  draft: Draft;
  past: Array<{ draft: Draft; label: string }>;
}

type Action =
  | { type: 'apply'; fn: (d: Draft) => Draft; label: string }
  | { type: 'replace'; draft: Draft; label: string }
  | { type: 'undo' };

function reducer(state: StoreState, action: Action): StoreState {
  switch (action.type) {
    case 'apply': {
      const next = action.fn(state.draft);
      if (next === state.draft) return state;
      return { draft: next, past: [...state.past, { draft: state.draft, label: action.label }].slice(-MAX_UNDO) };
    }
    case 'replace':
      return {
        draft: action.draft,
        past: [...state.past, { draft: state.draft, label: action.label }].slice(-MAX_UNDO),
      };
    case 'undo': {
      const last = state.past[state.past.length - 1];
      if (!last) return state;
      return { draft: last.draft, past: state.past.slice(0, -1) };
    }
  }
}

function load(): StoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { draft: validateDraft(JSON.parse(raw)), past: [] };
  } catch {
    // Corrupt storage: start fresh rather than crash.
  }
  return { draft: createDraft(), past: [] };
}

export function useDraftStore() {
  const [state, dispatch] = useReducer(reducer, undefined, load);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.draft));
    } catch {
      // Storage full or disabled (private mode); the in-memory draft still works.
    }
  }, [state.draft]);

  const apply = useCallback((label: string, fn: (d: Draft) => Draft) => dispatch({ type: 'apply', fn, label }), []);
  const replace = useCallback((label: string, draft: Draft) => dispatch({ type: 'replace', draft, label }), []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);

  return {
    draft: state.draft,
    apply,
    replace,
    undo,
    undoLabel: state.past[state.past.length - 1]?.label ?? null,
  };
}
