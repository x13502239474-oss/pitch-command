import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { TacticConfig } from '@pitch-command/shared';

export interface UserInfo {
  id: string;
  username: string;
  email: string;
}

interface SquadFilterState {
  unit: string;
  pos: string;
  q: string;
  scrollY: number;
}

interface AppState {
  token: string | null;
  user: UserInfo | null;
  activeSaveId: string | null;
  theme: 'dark' | 'light';

  // Preserved UI navigation contexts (never lost on route switch)
  squadFilter: SquadFilterState;
  tacticDraft: Record<string, TacticConfig>; // keyed by saveId

  setAuth: (token: string, user: UserInfo) => void;
  logout: () => void;
  setActiveSaveId: (saveId: string | null) => void;
  toggleTheme: () => void;
  setSquadFilter: (patch: Partial<SquadFilterState>) => void;
  setTacticDraft: (saveId: string, config: TacticConfig | null) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      activeSaveId: null,
      theme: 'dark',
      squadFilter: { unit: 'FIRST_TEAM', pos: 'ALL', q: '', scrollY: 0 },
      tacticDraft: {},

      setAuth: (token, user) => set({ token, user }),
      logout: () => set({ token: null, user: null, activeSaveId: null }),
      setActiveSaveId: (saveId) => set({ activeSaveId: saveId }),
      toggleTheme: () =>
        set((state) => {
          const next = state.theme === 'dark' ? 'light' : 'dark';
          document.documentElement.setAttribute('data-theme', next);
          return { theme: next };
        }),
      setSquadFilter: (patch) =>
        set((state) => ({ squadFilter: { ...state.squadFilter, ...patch } })),
      setTacticDraft: (saveId, config) =>
        set((state) => {
          const next = { ...state.tacticDraft };
          if (config === null) delete next[saveId];
          else next[saveId] = config;
          return { tacticDraft: next };
        }),
    }),
    {
      name: 'pitch-command-state',
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        activeSaveId: state.activeSaveId,
        theme: state.theme,
      }),
    }
  )
);
