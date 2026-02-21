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

  // Loading states
  isSaving: boolean;
  isProcessingCommand: boolean;
  error: string | null;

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

          // Legacy migration: wrap in Page node if not already present
          if (parsed.type === 'doc' && parsed.content && parsed.content.length > 0 && parsed.content[0].type !== 'page') {
            console.log('Migrating legacy content to Page format');
            parsed.content = [{ type: 'page', content: parsed.content }];
          }
          content = parsed;
        } catch {
          // Not JSON ─ raw HTML produced by the AI content generator.
          // We signal the mounted editor via a custom event so it can call
          // setContent(html) and use TipTap's full HTML parser pipeline.
          console.log('Content is raw HTML ─ signaling editor via editorStore.pendingRawHtml');
          rawHtml = typeof raw === 'string' ? raw : '';
        }
      }

      // Load Page Settings from metadata
      const loadedSettings = doc.metadata?.pageSettings;
      let pageSettings = get().pageSettings;
      if (loadedSettings) {
        pageSettings = { ...pageSettings, ...loadedSettings };
      }

      set({
        documentId: doc.id,
        title: doc.metadata?.title || 'Untitled Document',
        documentJson: content,
        pageSettings,
        error: null,
        isSaving: false
      });

      // Signal the editor to inject raw HTML via the store (no setTimeout race)
      if (rawHtml !== null) {
        useEditorStore.getState().setPendingRawHtml(rawHtml);
      }

      // Check for an unsaved draft (crash recovery)
      try {
        const draftKey = `documate_draft_${doc.id}`;
        const draftRaw = localStorage.getItem(draftKey);
        if (draftRaw) {
          const draft = JSON.parse(draftRaw) as { json: Content; timestamp: number };
          const ageMs = Date.now() - draft.timestamp;
          // Only offer recovery for drafts less than 24 hours old
          if (ageMs < 86_400_000) {
            const minutesAgo = Math.round(ageMs / 60_000);
            const timeLabel = minutesAgo < 1 ? 'just now' : `${minutesAgo} minute${minutesAgo === 1 ? '' : 's'} ago`;
            toast('Unsaved draft found', {
              description: `A local draft from ${timeLabel} was found. Restore it?`,
              duration: 15_000,
              action: {
                label: 'Restore',
                onClick: () => {
                  useDocumentStore.getState().setDocumentJson(draft.json, false);
                  localStorage.removeItem(draftKey);
                },
              },
              cancel: {
                label: 'Dismiss',
                onClick: () => localStorage.removeItem(draftKey),
              },
            });
          } else {
            localStorage.removeItem(draftKey);
          }
        }
      } catch {
        // localStorage unavailable — skip silently
      }
    } catch (error) {
      set({ error: (error as Error).message, isSaving: false });
    }
  },

  saveToBackend: async (force = false) => {
    const { documentId, documentJson, title, pageSettings, isDirty, isSaving } = get();
    if (!documentId || isSaving) return;
    if (!isDirty && !force) return;

    // Size guard — warn or block before sending an oversized document
    const jsonSize = JSON.stringify(documentJson).length;
    if (jsonSize > 10_000_000) {
      toast.error('Document is too large to save (>10 MB). Please split it into smaller documents.');
      return;
    }
    if (jsonSize > 5_000_000) {
      toast.warning('Document is very large (>5 MB). Consider splitting it into multiple documents.');
    }

    set({ isSaving: true, error: null });
    try {
      // Convert TipTap JSON to backend Document format
      // For now, treating entire document as one element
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
      // Clear the local draft — backend save succeeded
      try {
        localStorage.removeItem(`documate_draft_${documentId}`);
      } catch { /* ignore */ }
      await get().updateRAGStatus();
    } catch (error) {
      set({ error: (error as Error).message, isSaving: false });
    }
  },

  pendingEdit: null,
  clearPendingEdit: () => set({ pendingEdit: null }),

  applyAIEdit: (edit: EditInstruction) => {
    // Stage the edit for the editor component to apply
    set({ pendingEdit: edit });

    // Add to audit log
    get().addAuditEntry({
      command: edit.explanation,
      result: `Applied: ${edit.action}`,
      snapshotBefore: get().documentJson,
    });
  },

  updateRAGStatus: async () => {
    // RAG functionality has been removed in favor of direct DB access
    set({ ragStatus: { status: 'ready', chunks_count: 0 }, isIndexing: false });
  },

  setError: (error: string | null) => set({ error }),
}));
