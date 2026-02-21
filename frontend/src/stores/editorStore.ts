import { create } from 'zustand';

interface EditorState {
  // ── Pagination context (synced from usePagination hook) ──────────────────
  currentPage: number;
  totalPages: number;
  setCurrentPage: (n: number) => void;
  setTotalPages: (n: number) => void;

  // ── Raw HTML pending injection (replaces the setTimeout/window event hack) ─
  // documentStore.loadDocument() sets this when content is raw HTML.
  // DocumentEditor watches it in a useEffect, processes it, then clears it.
  pendingRawHtml: string | null;
  setPendingRawHtml: (html: string | null) => void;

  // ── AI Sidebar visibility (replaces toggle-ai-sidebar window event) ────────
  isSidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;

  // ── Instruction to pre-fill in AI Sidebar ─────────────────────────────────
  // Set by the BubbleMenu "Ask AI" button; AISidebar clears it after reading.
  pendingSidebarInstruction: string | null;
  setPendingSidebarInstruction: (instruction: string | null) => void;

  // ── Editor toolbar visibility ──────────────────────────────────────────────
  isToolbarOpen: boolean;
  setToolbarOpen: (open: boolean) => void;
  toggleToolbar: () => void;

  // ── Selected AI model (persists across sidebar remounts) ──────────────────
  selectedModel: string;
  setSelectedModel: (model: string) => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  currentPage: 1,
  totalPages: 1,
  setCurrentPage: (currentPage) => set({ currentPage }),
  setTotalPages: (totalPages) => set({ totalPages }),

  pendingRawHtml: null,
  setPendingRawHtml: (pendingRawHtml) => set({ pendingRawHtml }),

  isSidebarOpen: false,
  setSidebarOpen: (isSidebarOpen) => set({ isSidebarOpen }),
  toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),

  pendingSidebarInstruction: null,
  setPendingSidebarInstruction: (pendingSidebarInstruction) =>
    set({ pendingSidebarInstruction }),

  isToolbarOpen: false,
  setToolbarOpen: (isToolbarOpen) => set({ isToolbarOpen }),
  toggleToolbar: () => set((state) => ({ isToolbarOpen: !state.isToolbarOpen })),

  selectedModel: 'gemini-flash',
  setSelectedModel: (selectedModel) => set({ selectedModel }),
}));
