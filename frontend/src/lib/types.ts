// API Configuration
export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8001';

// API endpoints
export const API_ENDPOINTS = {
  // AI Commands
  AI_PROCESS_COMMAND: '/api/ai/process-command',
  AI_AUDIT: (docId: string) => `/api/ai/audit/${docId}`,
  AI_HEALTH: '/api/ai/health',
  AI_SEARCH_GLOBAL: '/api/ai/search/global',
  AI_EDIT_DOCUMENT: '/api/ai/edit-document',
  AI_CHAT_HISTORY: (docId: string) => `/api/ai/chat/${docId}`,
  AI_CHAT_MESSAGE: '/api/ai/chat/message',
  AI_CHAT_QUERY: '/api/ai/chat/query',
  AI_GENERATE_CONTENT: '/api/ai/generate-content',
  AI_GENERATE_IMAGE: '/api/ai/generate-image',
  AI_ANALYZE_DOCUMENT: '/api/ai/analyze-document',
  AI_RESEARCH_TASK: '/api/ai/research-task',
  AI_PLANNER_CREATE: '/api/planner/create-plan',
  AI_SMART_EDIT: '/api/ai/smart-edit',
  AI_ANALYZE_VISION: '/api/ai/analyze-vision',
  UPLOAD: '/api/upload',

  // Documents
  DOCUMENTS_LIST: '/api/documents/',
  DOCUMENTS_CREATE: '/api/documents/',
  DOCUMENTS_GET: (docId: string) => `/api/documents/${docId}`,
  DOCUMENTS_UPDATE: (docId: string) => `/api/documents/${docId}`,
  DOCUMENTS_DELETE: (docId: string) => `/api/documents/${docId}`,
  DOCUMENTS_INDEX: (docId: string) => `/api/documents/${docId}/index`,
  DOCUMENTS_CLEAR_INDEX: (docId: string) => `/api/documents/${docId}/clear-index`,
  DOCUMENTS_RAG_STATUS: (docId: string) => `/api/documents/${docId}/rag-status`,
  DOCUMENTS_GENERATE_IMAGE: (docId: string) => `/api/documents/${docId}/generate-image`,
  DOCUMENTS_VERSIONS: (docId: string) => `/api/documents/${docId}/versions`,
  DOCUMENTS_VERSION_GET: (docId: string, versionId: string) => `/api/documents/${docId}/versions/${versionId}`,
  DOCUMENTS_RESTORE: (docId: string, versionId: string) => `/api/documents/${docId}/restore/${versionId}`,
  DOCUMENTS_EXPORT: (docId: string) => `/api/documents/${docId}/export`,
  DOCUMENTS_DUPLICATE: (docId: string) => `/api/documents/${docId}/duplicate`,
  DOCUMENTS_SHARE: (docId: string) => `/api/documents/${docId}/share`,
  DOCUMENTS_TRASH: '/api/documents/trash',
  DOCUMENTS_UNDELETE: (docId: string) => `/api/documents/${docId}/undelete`,
  DOCUMENTS_PIN: (docId: string) => `/api/documents/${docId}/pin`,

  // Health
  HEALTH: '/health',
};

// Document Types
export interface DocumentElement {
  id: string;
  type: 'header' | 'paragraph' | 'table' | 'list' | 'image' | 'container';
  content: string;
  metadata: Record<string, any>;
  style: Record<string, any>;
  embedding?: number[];
}

export interface Document {
  id: string;
  elements: DocumentElement[];
  metadata: Record<string, any>;
  is_pinned?: boolean;
  created_at: string;
  updated_at: string;
}

// AI Command Types
export interface CommandRequest {
  command: string;
  document: Document;
  doc_id: string;
  element_id?: string;
}

export interface EditDocumentRequest {
  doc_id: string;
  html: string;
  instruction: string;
}

export interface EditDocumentResponse {
  html: string;
  message?: string;
  page_settings?: {
    margins?: { top: number; bottom: number; left: number; right: number };
    headerSize?: number;
    footerSize?: number;
    size?: 'a4' | 'letter';
    orientation?: 'portrait' | 'landscape';
  };
  insert_mode?: 'replace' | 'append' | 'prepend';
  append_mode?: boolean;
}

export interface EditInstruction {
  action: 'update_style' | 'insert_element' | 'replace_content' | 'generate_image' | 'align_content' | 'delete_element';
  target_element_id: string;
  changes: Record<string, any>;
  preserve_content: boolean;
  explanation: string;
}

// Global Search Types
export interface GlobalSearchRequest {
  query: string;
  limit?: number;
}

export interface GlobalSearchResult {
  doc_id: string;
  title: string;
  snippet: string;
  score: number;
}

export interface GlobalSearchResponse {
  results: GlobalSearchResult[];
  total: number;
}

export interface GenerateContentRequest {
  topic: string;
  action: string;
  tone: string;
  count: number;
  doc_type: string;
  context?: string;
  doc_id?: string;
  model?: string;
}

export interface GenerateContentResponse {
  html: string;
  message: string;
}

// RAG Status Types
export interface RAGStatus {
  status: 'idle' | 'indexing' | 'ready' | 'error';
  chunks_count: number;
  last_indexed?: string;
  message?: string;
}

// RAG Chat Types
export interface RAGChatRequest {
  doc_id: string;
  query: string;
  top_k?: number;
}

export interface RAGChatResponse {
  answer: string;
  sources: string[];
  chunks_used: number;
}

// Document list item returned by listDocuments()
export interface DocumentListItem {
  id: string;
  title: string;
  is_pinned?: boolean;
  created_at: string;
  updated_at: string;
  elements_count: number;
  last_ai_action?: string;
  last_ai_at?: string;
}

// Health check response
export interface HealthCheckResponse {
  status: string;
  version?: string;
  database?: string;
  ai_engine?: string;
}

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  error?: string;
}

// Audit Log Types
export interface AuditEntry {
  id: string;
  doc_id: string;
  user_id?: string;
  command: string;
  action_taken: string;
  changes_applied: Record<string, any>;
  success: boolean;
  error_message?: string;
  timestamp: string;
}

// Image Generation Types
export interface ImageGenerationRequest {
  prompt: string;
  doc_id: string;
  style?: string;
  element_id?: string;
  resolution?: string;
}

export interface ImageGenerationResponse {
  image_url: string;
  prompt_used: string;
  timestamp: string;
}

// Analysis Types
export interface DocumentAnalysisRequest {
  doc_id: string;
  html: string;
  instruction: string;
}

export interface DocumentStats {
  word_count: number;
  character_count: number;
  reading_time_minutes: number;
  complexity_index: number;
}

export interface AnalysisSection {
  title: string;
  score?: number;
  content: string;
  recommendations?: string[];
}

export interface DocumentAnalysisResponse {
  analysis: {
    summary?: string;
    key_points?: string[];
    readability?: {
      flesch_score: number;
      reading_level: string;
    };
    tone?: {
      primary: string;
      secondary?: string;
      formal_score: number;
    };
    quality?: {
      overall: number;
      clarity: number;
      structure: number;
      impact: number;
    };
    swot?: {
      strengths: string[];
      weaknesses: string[];
      opportunities: string[];
      threats: string[];
    };
  };
  explanation: string;
}

// Research Types
export interface ResearchTaskRequest {
  doc_id: string;
  html: string;
  instruction: string;
  target_text?: string;
  citation_style?: 'APA' | 'MLA' | 'Chicago' | 'Harvard' | 'Vancouver';
}

export interface ResearchResult {
  claims_verified?: { claim: string; status: 'verified' | 'refuted' | 'unclear'; source?: string }[];
  statistics?: { value: string; context: string; source: string }[];
  citations?: string[];
  bibliography?: string[];
  sources?: { title: string; url: string; snippet?: string }[];
}

export interface ResearchTaskResponse {
  html?: string;
  data: ResearchResult;
  message: string;
}

// Chat Persistence Types
export interface ChatMessage {
  id: string;
  doc_id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface CreateChatMessageRequest {
  doc_id: string;
  role: 'user' | 'assistant';
  content: string;
}

// Version Control Types
export interface DocumentVersion {
  id: string;
  doc_id: string;
  title: string;
  created_at: string;
  version_number?: number;
}

export interface VersionDetailResponse extends DocumentVersion {
  content: string;
  elements: any[];
}

// Export & Share Types
export interface ExportRequest {
  format: 'pdf' | 'docx' | 'html' | 'md' | 'txt';
  include_images?: boolean;
}

export interface ShareResponse {
  link: string;
  qr_code: string;
  expires_at?: string;
}

// Smart Edit Types (LLM-only universal document control)
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface PageOperation {
  action: 'add_pages' | 'delete_page' | 'insert_page' | 'move_page';
  count?: number;
  page_number?: number;
  after_page?: number;
  from_page?: number;
  to_page?: number;
  content_hint?: string;
}

export interface SmartEditResponse {
  action_type: 'html_update' | 'page_operation' | 'answer' | 'clarify';
  html?: string;
  page_operation?: PageOperation;
  insert_mode?: 'replace' | 'append' | 'prepend' | 'insert_at_page';
  target_page_index?: number;
  page_settings?: {
    size?: 'a4' | 'letter';
    orientation?: 'portrait' | 'landscape';
    margins?: { top: number; bottom: number; left: number; right: number };
    headerSize?: number;
    footerSize?: number;
  };
  message: string;
  answer?: string;
  append_mode?: boolean;
  reviewer_feedback?: string;
}

// Planner Types
export interface PlanStep {
  id: number;
  action: string;
  description: string;
  params?: any;
}

export interface PlannerRequest {
  instruction: string;
  doc_id?: string;
  html?: string;
  model?: string;
}

export interface PlannerResponse {
  goal: string;
  steps: PlanStep[];
}

export interface ReviewResponse {
  status: 'pass' | 'fail';
  score: number;
  feedback: string;
  improvement_suggestions?: string;
}
export interface VisionAnalyzeRequest {
  doc_id: string;
  image_data: string;
  instruction?: string;
  model?: string;
  image_mime_type?: string;
}

export interface VisionAnalyzeResponse {
  action_type: 'html_update' | 'answer' | 'clarify';
  html?: string;
  message: string;
  answer?: string;
}
