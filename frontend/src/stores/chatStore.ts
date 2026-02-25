import { create } from 'zustand';
import { apiClient } from '@/lib/api';

const MAX_MESSAGES = 200;
const DROP_COUNT = 50; // drop oldest N when cap is hit

// Internal store type — uses epoch ms for easy display calculations.
// API responses return ISO strings which are converted at the boundary
// inside loadChatHistory().
export interface StoreChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number; // epoch ms
  actionType?: string; // 'html_update' | 'page_operation' | 'answer' | 'clarify' | 'analysis'
  analysisData?: any;
}

interface ChatState {
  chatMessages: StoreChatMessage[];
  hasOlderMessages: boolean;
  addChatMessage: (msg: StoreChatMessage) => void;
  clearChatMessages: () => void;
  loadChatHistory: (docId: string) => Promise<void>;
  loadOlderMessages: (docId: string, offset: number) => Promise<void>;
  updateMessage: (id: string, content: string) => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  chatMessages: [
    {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hi! I'm your AI Layout Assistant. Describe how you want to change the document structure, style, or content.",
      timestamp: Date.now(),
    },
  ],
  hasOlderMessages: false,

  addChatMessage: (msg) =>
    set((state) => {
      const next = [...state.chatMessages, msg];
      // Cap at MAX_MESSAGES — drop oldest DROP_COUNT when over limit
      if (next.length > MAX_MESSAGES) {
        return { chatMessages: next.slice(DROP_COUNT) };
      }
      return { chatMessages: next };
    }),

  clearChatMessages: () => set({ chatMessages: [], hasOlderMessages: false }),

  loadChatHistory: async (docId: string) => {
    try {
      const messages = await apiClient.getChatHistory(docId, 200, 0);
      if (messages && messages.length > 0) {
        const mapped: StoreChatMessage[] = messages.map((m) => ({
          id: m.id,
          role: m.role as 'user' | 'assistant',
          content: m.content,
          // Convert ISO string → epoch ms at the API boundary
          timestamp: new Date(m.timestamp).getTime(),
        }));
        // If backend returned exactly 200, there may be older ones
        set({
          chatMessages: mapped,
          hasOlderMessages: messages.length >= 200,
        });
      }
    } catch (error) {
      console.error('Failed to load chat history:', error);
    }
  },

  loadOlderMessages: async (docId: string, offset: number) => {
    try {
      const messages = await apiClient.getChatHistory(docId, 50, offset);
      if (messages && messages.length > 0) {
        const mapped: StoreChatMessage[] = messages.map((m) => ({
          id: m.id,
          role: m.role as 'user' | 'assistant',
          content: m.content,
          timestamp: new Date(m.timestamp).getTime(),
        }));
        set((state) => ({
          chatMessages: [...mapped, ...state.chatMessages],
          hasOlderMessages: messages.length >= 50,
        }));
      } else {
        set({ hasOlderMessages: false });
      }
    } catch (error) {
      console.error('Failed to load older messages:', error);
    }
  },

  updateMessage: (id, content) =>
    set((state) => ({
      chatMessages: state.chatMessages.map((m) =>
        m.id === id ? { ...m, content } : m
      ),
    })),
}));
