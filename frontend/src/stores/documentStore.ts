import { create } from 'zustand';
import type { JSONContent, Content } from '@tiptap/react';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api';
import type { EditInstruction, RAGStatus, DocumentListItem } from '@/lib/types';
import { useEditorStore } from './editorStore';

export interface AuditEntry {
  id: string;
  timestamp: number;
  command: string;
  result: string;
  snapshotBefore: Content | null;
}


export interface PageMargins {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PageSettings {
  size: 'a4' | 'letter';
  orientation: 'portrait' | 'landscape';
  margins: PageMargins;
  headerSize: number; // in mm
  footerSize: number; // in mm
}

interface DocumentState {
  // Document content
  documentJson: Content;
  title: string;
  documentId: string | null;
  pageSettings: PageSettings;

  // Audit & History
  auditLog: AuditEntry[];
  undoStack: Content[];
  redoStack: Content[];

  // Statistics
  characterCount: number;
  wordCount: number;

  // Sync state
  isDirty: boolean;

  // RAG Status
  ragStatus: RAGStatus;
  isIndexing: boolean;

  // Analysis & Metrics
  lastAnalysis: any | null;
  setLastAnalysis: (analysis: any) => void;

  // Loading states
  isSaving: boolean;
  isProcessingCommand: boolean;
  error: string | null;

  // Versions
  versions: any[];
  loadVersions: () => Promise<void>;
  createVersion: () => Promise<void>;

  // Comparison Hub
  comparisonMode: {
    active: boolean;
    comparingToId: string | null;
    originalContent: Content | null;
  };
  startComparison: (id: string, snapshot: Content, currentContent: Content) => void;
  stopComparison: () => Content | null;

  // Actions - Original
  setDocumentJson: (json: Content, emitSnapshot?: boolean) => void;
  setTitle: (title: string) => void;
  setPageSettings: (settings: Partial<PageSettings>) => void;
  pushUndo: (snapshot: Content) => void;
  popUndo: () => Content | undefined;
  pushRedo: (snapshot: Content) => void;
  popRedo: () => Content | undefined;
  addAuditEntry: (entry: Omit<AuditEntry, 'id' | 'timestamp'>) => void;
  setStats: (stats: { characters: number; words: number }) => void;
  setDirty: (isDirty: boolean) => void;

  // Actions - Backend Integration
  createDocument: (data?: { title?: string; prompt?: string }) => Promise<void>;
  loadDocument: (id: string) => Promise<void>;
  saveToBackend: (force?: boolean) => Promise<void>;
  applyAIEdit: (edit: EditInstruction) => void;
  updateRAGStatus: () => Promise<void>;
  clearRAGMemory: () => Promise<void>;
  // AI Actions
  pendingEdit: EditInstruction | null;
  clearPendingEdit: () => void;

  // Error
  setError: (error: string | null) => void;
}

const MAX_STACK_SIZE = 50;

const defaultContent: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'page',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Welcome to DocuMate AI' }],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Start typing your document here. Use the toolbar above for formatting, or ask the AI assistant on the right to help you edit.',
            },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Features' }],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Rich text editing with full formatting support' }] },
              ],
            },
            {
              type: 'listItem',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'AI-powered document modifications' }] },
              ],
            },
            {
              type: 'listItem',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Content preservation safeguards' }] },
              ],
            },
          ],
        },
      ],
    },
  ],
};

export const useDocumentStore = create<DocumentState>((set, get) => ({
  documentJson: defaultContent,
  title: 'Untitled Document',
  documentId: null,
  pageSettings: {
    size: 'a4',
    orientation: 'portrait',
    margins: {
      top: 25.4,    // 1 inch
      bottom: 25.4,
      left: 25.4,
      right: 25.4
    },
    headerSize: 15,
    footerSize: 15
  },
  auditLog: [],
  undoStack: [],
  redoStack: [],
  ragStatus: { status: 'idle', chunks_count: 0 },
  isIndexing: false,
  isSaving: false,
  isProcessingCommand: false,
  isDirty: false,
  error: null,
  characterCount: 0,
  wordCount: 0,
  lastAnalysis: null,
  versions: [],
  comparisonMode: {
    active: false,
    comparingToId: null,
    originalContent: null,
  },

  setLastAnalysis: (analysis) => set({ lastAnalysis: analysis }),

  startComparison: (id, snapshot, currentContent) => {
    set({
      comparisonMode: {
        active: true,
        comparingToId: id,
        originalContent: currentContent
      }
    });
  },

  stopComparison: () => {
    const { comparisonMode } = get();
    set({
      comparisonMode: {
        active: false,
        comparingToId: null,
        originalContent: null
      }
    });
    return comparisonMode.originalContent;
  },

  loadVersions: async () => {
    const { documentId } = get();
    if (!documentId) return;
    try {
      const versions = await apiClient.listVersions(documentId);
      set({ versions });
    } catch (err) {
      console.error('Failed to load versions:', err);
    }
  },

  createVersion: async () => {
    const { documentId, loadVersions } = get();
    if (!documentId) return;
    try {
      await apiClient.createVersion(documentId);
      await loadVersions();
      toast.success('Version snapshot saved to cloud');
    } catch (err) {
      toast.error('Failed to create version');
    }
  },

  clearRAGMemory: async () => {
    const { documentId } = get();
    if (!documentId) return;
    try {
      await apiClient.clearIndex(documentId);
      set({ ragStatus: { status: 'idle', chunks_count: 0 } });
      toast.success('RAG Memory cleared');
    } catch (err) {
      toast.error('Failed to clear memory');
    }
  },

  setDocumentJson: (json, emitSnapshot = true) => {
    // If emitSnapshot is true, it means it's a NEW action, so we clear redo stack
    if (emitSnapshot) {
      set({ documentJson: json, redoStack: [], isDirty: true });
    } else {
      set({ documentJson: json, isDirty: true });
    }
  },
  setTitle: (title) => set({ title, isDirty: true }),
  setPageSettings: (settings) => set((state) => ({ pageSettings: { ...state.pageSettings, ...settings }, isDirty: true })),

  pushUndo: (snapshot) =>
    set((state) => {
      const newStack = [...state.undoStack, snapshot];
      if (newStack.length > MAX_STACK_SIZE) {
        newStack.shift(); // Keep within limits
      }
      return { undoStack: newStack };
    }),

  popUndo: () => {
    const stack = get().undoStack;
    if (stack.length === 0) return undefined;
    const last = stack[stack.length - 1];
    set({ undoStack: stack.slice(0, -1) });
    return last;
  },

  pushRedo: (snapshot) =>
    set((state) => {
      const newStack = [...state.redoStack, snapshot];
      if (newStack.length > MAX_STACK_SIZE) {
        newStack.shift();
      }
      return { redoStack: newStack };
    }),

  popRedo: () => {
    const stack = get().redoStack;
    if (stack.length === 0) return undefined;
    const last = stack[stack.length - 1];
    set({ redoStack: stack.slice(0, -1) });
    return last;
  },

  addAuditEntry: (entry) =>
    set((state) => ({
      auditLog: [
        ...state.auditLog,
        { ...entry, id: crypto.randomUUID(), timestamp: Date.now() },
      ],
    })),

  setStats: (stats) => set({ characterCount: stats.characters, wordCount: stats.words }),
  setDirty: (isDirty) => set({ isDirty }),

  // Backend Integration
  createDocument: async (data) => {
    try {
      const response = await apiClient.createDocument(data);
      const docId = response.data?.document_id;

      if (docId) {
        set({ documentId: docId, error: null });
        await get().updateRAGStatus();
      }
    } catch (error) {
      const err = error as Error;
      set({ error: err.message });
    }
  },

  loadDocument: async (id: string) => {
    try {
      set({ isSaving: true, error: null });
      const doc = await apiClient.getDocument(id);

      let content: Content = defaultContent;
      let rawHtml: string | null = null;

      if (doc.elements && doc.elements.length > 0) {
        const mainElem = doc.elements.find((e) => e.id === 'main-content') || doc.elements[0];
        const raw = mainElem.content;

        try {
          const parsed = JSON.parse(raw) as JSONContent;
          if (parsed.type === 'doc' && parsed.content?.[0]?.type !== 'page') {
            parsed.content = [{ type: 'page', content: parsed.content }];
          }
          content = parsed;
        } catch {
          rawHtml = typeof raw === 'string' ? raw : '';
        }
      }

      set({
        documentId: doc.id,
        title: doc.metadata?.title || 'Untitled Document',
        documentJson: content,
        pageSettings: { ...get().pageSettings, ...doc.metadata?.pageSettings },
        error: null,
        isSaving: false
      });

      if (rawHtml !== null) {
        useEditorStore.getState().setPendingRawHtml(rawHtml);
      }
    } catch (error) {
      set({ error: (error as Error).message, isSaving: false });
    }
  },

  saveToBackend: async (force = false) => {
    const { documentId, documentJson, title, pageSettings, isDirty, isSaving } = get();
    if (!documentId || isSaving) return;
    if (!isDirty && !force) return;

    set({ isSaving: true, error: null });
    try {
      await apiClient.updateDocument(documentId, {
        id: documentId,
        elements: [{
          id: 'main-content',
          type: 'container',
          content: JSON.stringify(documentJson),
          metadata: { title },
          style: {},
        }],
        metadata: {
          title,
          pageSettings
        },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      set({ isSaving: false, isDirty: false });
      await get().updateRAGStatus();
    } catch (error) {
      set({ error: (error as Error).message, isSaving: false });
    }
  },

  pendingEdit: null,
  clearPendingEdit: () => set({ pendingEdit: null }),

  applyAIEdit: (edit: EditInstruction) => {
    set({ pendingEdit: edit });
    get().addAuditEntry({
      command: edit.explanation,
      result: `Applied: ${edit.action}`,
      snapshotBefore: get().documentJson,
    });
  },

  updateRAGStatus: async () => {
    const { documentId } = get();
    if (!documentId) return;
    try {
      const status = await apiClient.getRAGStatus(documentId);
      set({ ragStatus: status, isIndexing: status.status === 'indexing' });
    } catch {
      set({ ragStatus: { status: 'error', chunks_count: 0 }, isIndexing: false });
    }
  },

  setError: (error: string | null) => set({ error }),
}));
