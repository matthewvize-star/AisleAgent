import { create } from 'zustand';

interface SessionState {
  selectedListId: string | null;
  selectList: (id: string | null) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  selectedListId: null,
  selectList: (selectedListId) => set({ selectedListId }),
}));
