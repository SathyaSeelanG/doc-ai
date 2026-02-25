import axios, { AxiosInstance } from 'axios';
import {
    API_BASE_URL,
    API_ENDPOINTS,
    CommandRequest,
    EditInstruction,
    Document,
    ApiResponse,
    RAGStatus,
    RAGChatResponse,
    AuditEntry,
    ImageGenerationRequest,
    ImageGenerationResponse,
    EditDocumentResponse,
    ChatMessage,
    CreateChatMessageRequest,
    GenerateContentRequest,
    GenerateContentResponse,
    DocumentAnalysisRequest,
    DocumentAnalysisResponse,
    ResearchTaskRequest,
    ResearchTaskResponse,
    DocumentVersion,
    VersionDetailResponse,
    ExportRequest,
    ShareResponse,
    DocumentListItem,
    HealthCheckResponse,
    PlannerResponse,
    ChatTurn,
    SmartEditResponse,
    ReviewResponse,
    VisionAnalyzeRequest,
    VisionAnalyzeResponse,
    GlobalSearchRequest,
    GlobalSearchResponse,
} from './types';

class ApiClient {
    // ... (previous methods)

    // Version Control
    async createVersion(docId: string): Promise<ApiResponse> {
        const response = await this.client.post<ApiResponse>(
            API_ENDPOINTS.DOCUMENTS_VERSIONS(docId)
        );
        return response.data;
    }

    async listVersions(docId: string): Promise<DocumentVersion[]> {
        const response = await this.client.get<DocumentVersion[]>(
            API_ENDPOINTS.DOCUMENTS_VERSIONS(docId)
        );
        return response.data;
    }

    async getVersion(docId: string, versionId: string): Promise<VersionDetailResponse> {
        const response = await this.client.get<VersionDetailResponse>(
            API_ENDPOINTS.DOCUMENTS_VERSION_GET(docId, versionId)
        );
        return response.data;
    }

    async restoreVersion(docId: string, versionId: string): Promise<ApiResponse> {
        const response = await this.client.post<ApiResponse>(
            API_ENDPOINTS.DOCUMENTS_RESTORE(docId, versionId)
        );
        return response.data;
    }

    // Export & Share
    async duplicateDocument(docId: string): Promise<ApiResponse> {
        const response = await this.client.post<ApiResponse>(
            API_ENDPOINTS.DOCUMENTS_DUPLICATE(docId)
        );
        return response.data;
    }

    async shareDocument(docId: string): Promise<ShareResponse> {
        const response = await this.client.get<ShareResponse>(
            API_ENDPOINTS.DOCUMENTS_SHARE(docId)
        );
        return response.data;
    }

    // Direct download is handled by window.open or anchor tag, but we can have a helper
    getExportUrl(docId: string, format: string): string {
        return `${API_BASE_URL}${API_ENDPOINTS.DOCUMENTS_EXPORT(docId)}?format=${format}`;
    }
    private client: AxiosInstance;

    constructor() {
        this.client = axios.create({
            baseURL: API_BASE_URL,
            headers: {
                'Content-Type': 'application/json',
            },
            timeout: 60000, // 60s default — AI calls can be slow on rate-limited tiers
        });

        // Response interceptor for error handling
        this.client.interceptors.response.use(
            (response) => response,
            (error) => {
                if (error.response) {
                    console.error('API Error:', error.response.data);
                    throw new Error(error.response.data.detail || 'API request failed');
                } else if (error.request) {
                    console.error('Network Error:', error.request);
                    throw new Error('Network error - please check your connection');
                } else {
                    console.error('Error:', error.message);
                    throw error;
                }
            }
        );
    }

    // AI Commands
    async processCommand(request: CommandRequest): Promise<EditInstruction> {
        const response = await this.client.post<EditInstruction>(
            API_ENDPOINTS.AI_PROCESS_COMMAND,
            request
        );
        return response.data;
    }

    async editDocument(docId: string, html: string, instruction: string, model: string = 'groq'): Promise<EditDocumentResponse> {
        // AI edit can take 35-40s when Gemini hits rate limits (2 × 15s waits + inference).
        // Use a per-request timeout that exceeds the backend's worst-case processing time.
        const response = await this.client.post<EditDocumentResponse>(
            API_ENDPOINTS.AI_EDIT_DOCUMENT,
            { doc_id: docId, html, instruction, model },
            { timeout: 90000 }, // 90s — overrides the 60s default for this long-running call
        );
        return response.data;
    }

    async getGlobalActivity(limit = 10): Promise<AuditEntry[]> {
        const response = await this.client.get<AuditEntry[]>(
            '/api/ai/activity',
            { params: { limit } }
        );
        return response.data;
    }

    async getAuditLog(docId: string): Promise<AuditEntry[]> {
        const response = await this.client.get<AuditEntry[]>(
            API_ENDPOINTS.AI_AUDIT(docId)
        );
        return response.data;
    }

    async checkAIHealth(): Promise<{ status: string; engine: string; version: string }> {
        const response = await this.client.get<{ status: string; engine: string; version: string }>(API_ENDPOINTS.AI_HEALTH);
        return response.data;
    }

    // Chat Persistence
    async getChatHistory(docId: string, limit = 200, offset = 0): Promise<ChatMessage[]> {
        const response = await this.client.get<ChatMessage[]>(
            API_ENDPOINTS.AI_CHAT_HISTORY(docId),
            { params: { limit, offset } },
        );
        return response.data;
    }

    async saveChatMessage(docId: string, role: 'user' | 'assistant', content: string): Promise<ChatMessage> {
        const response = await this.client.post<ChatMessage>(
            API_ENDPOINTS.AI_CHAT_MESSAGE,
            { doc_id: docId, role, content }
        );
        return response.data;
    }

    async ragChatQuery(docId: string, query: string, topK = 5): Promise<RAGChatResponse> {
        const response = await this.client.post<RAGChatResponse>(
            API_ENDPOINTS.AI_CHAT_QUERY,
            { doc_id: docId, query, top_k: topK }
        );
        return response.data;
    }

    async streamRagChat(
        docId: string,
        query: string,
        onToken: (token: string) => void,
        onSources?: (sources: string[]) => void,
        onDone?: () => void,
        onError?: (err: string) => void,
        signal?: AbortSignal
    ): Promise<void> {
        return this.streamSse<{ type: string; token?: string; sources?: string[]; message?: string }>(
            '/api/ai/chat/query/stream',
            { doc_id: docId, query, top_k: 5 },
            (data) => {
                if (data.type === 'sources' && data.sources) onSources?.(data.sources);
                if (data.type === 'token' && data.token) onToken(data.token);
                if (data.type === 'error') throw new Error(data.message || 'Chat stream failed');
                if (data.type === 'done') onDone?.();
            },
            onDone,
            onError,
            signal
        );
    }

    async generateContent(data: GenerateContentRequest): Promise<GenerateContentResponse> {
        const response = await this.client.post<GenerateContentResponse>(
            API_ENDPOINTS.AI_GENERATE_CONTENT,
            data
        );
        return response.data;
    }

    async streamGenerateContent(
        payload: GenerateContentRequest,
        onToken: (token: string) => void,
        onDone?: () => void,
        onError?: (error: string) => void,
        signal?: AbortSignal
    ): Promise<void> {
        return this.streamSse<{ token: string; error?: string }>(
            '/api/ai/generate-content/stream',
            payload,
            (data) => {
                if (data.error) throw new Error(data.error);
                if (data.token) onToken(data.token);
            },
            onDone,
            onError,
            signal
        );
    }

    /**
     * Universal Smart Edit with Token Streaming (A5 Upgrade)
     */
    async streamSmartEditDocument(
        payload: any, // Matches SmartEditRequest
        onToken: (token: string) => void,
        onDone?: () => void,
        onError?: (error: string) => void,
        signal?: AbortSignal
    ): Promise<void> {
        return this.streamSse<{ token: string; error?: string }>(
            '/api/ai/smart-edit/stream',
            payload,
            (data) => {
                if (data.error) throw new Error(data.error);
                if (data.token) onToken(data.token);
            },
            onDone,
            onError,
            signal
        );
    }

    /**
     * SSE Utility (Internal)
     */
    private async streamSse<T>(
        endpoint: string,
        payload: any,
        onData: (data: T) => void,
        onDone?: () => void,
        onError?: (error: string) => void,
        signal?: AbortSignal
    ): Promise<void> {
        try {
            const response = await fetch(`${API_BASE_URL}${endpoint}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
                signal,
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.message || `Stream request failed: ${response.status}`);
            }

            const reader = response.body?.getReader();
            if (!reader) throw new Error('Response body is not readable');

            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        try {
                            const json = JSON.parse(line.substring(6));
                            onData(json);
                        } catch (e) {
                            console.error('Failed to parse SSE line:', line);
                        }
                    }
                }
            }
            onDone?.();
        } catch (error: any) {
            console.error('SSE Stream Error:', error);
            onError?.(error.message || 'Unknown stream error');
        }
    }

    // Documents
    async createDocument(data?: { title?: string; prompt?: string; model?: string }): Promise<ApiResponse<{ document_id: string }>> {
        const response = await this.client.post<ApiResponse<{ document_id: string }>>(
            API_ENDPOINTS.DOCUMENTS_CREATE,
            data
        );
        return response.data;
    }

    async listDocuments(): Promise<DocumentListItem[]> {
        const response = await this.client.get<DocumentListItem[]>(
            API_ENDPOINTS.DOCUMENTS_LIST
        );
        return response.data;
    }

    async getDocument(docId: string): Promise<Document> {
        const response = await this.client.get<Document>(
            API_ENDPOINTS.DOCUMENTS_GET(docId)
        );
        return response.data;
    }

    async updateDocument(docId: string, document: Partial<Document>): Promise<ApiResponse> {
        const response = await this.client.put<ApiResponse>(
            API_ENDPOINTS.DOCUMENTS_UPDATE(docId),
            document
        );
        return response.data;
    }

    async deleteDocument(docId: string): Promise<ApiResponse> {
        const response = await this.client.delete<ApiResponse>(
            API_ENDPOINTS.DOCUMENTS_DELETE(docId)
        );
        return response.data;
    }

    async getTrash(): Promise<DocumentListItem[]> {
        const response = await this.client.get<DocumentListItem[]>(API_ENDPOINTS.DOCUMENTS_TRASH);
        return response.data;
    }

    async undeleteDocument(docId: string): Promise<ApiResponse> {
        const response = await this.client.post<ApiResponse>(API_ENDPOINTS.DOCUMENTS_UNDELETE(docId));
        return response.data;
    }

    async pinDocument(docId: string): Promise<ApiResponse<{ is_pinned: boolean }>> {
        const response = await this.client.post<ApiResponse<{ is_pinned: boolean }>>(API_ENDPOINTS.DOCUMENTS_PIN(docId));
        return response.data;
    }

    async indexDocument(docId: string): Promise<RAGStatus> {
        const response = await this.client.post<RAGStatus>(
            API_ENDPOINTS.DOCUMENTS_INDEX(docId)
        );
        return response.data;
    }

    async clearIndex(docId: string): Promise<ApiResponse> {
        const response = await this.client.post<ApiResponse>(
            API_ENDPOINTS.DOCUMENTS_CLEAR_INDEX(docId)
        );
        return response.data;
    }

    async getRAGStatus(docId: string): Promise<RAGStatus> {
        const response = await this.client.get<RAGStatus>(
            API_ENDPOINTS.DOCUMENTS_RAG_STATUS(docId)
        );
        return response.data;
    }

    async generateImage(
        docId: string,
        prompt: string,
        style: string = 'photorealistic'
    ): Promise<ImageGenerationResponse> {
        const response = await this.client.post<ImageGenerationResponse>(
            API_ENDPOINTS.AI_GENERATE_IMAGE,
            { doc_id: docId, prompt, style }
        );
        return response.data;
    }

    async analyzeDocument(data: DocumentAnalysisRequest): Promise<DocumentAnalysisResponse> {
        const response = await this.client.post<DocumentAnalysisResponse>(
            API_ENDPOINTS.AI_ANALYZE_DOCUMENT,
            data
        );
        return response.data;
    }
    async researchTask(data: ResearchTaskRequest): Promise<ResearchTaskResponse> {
        const response = await this.client.post<ResearchTaskResponse>(
            API_ENDPOINTS.AI_RESEARCH_TASK,
            data
        );
        return response.data;
    }

    async reviewEdit(originalHtml: string, editedHtml: string, instruction: string): Promise<ReviewResponse> {
        const response = await this.client.post<ReviewResponse>(
            '/api/ai/review',
            { original_html: originalHtml, edited_html: editedHtml, instruction }
        );
        return response.data;
    }

    async uploadImage(file: File): Promise<string> {
        const formData = new FormData();
        formData.append('file', file);

        const response = await this.client.post<{ url: string }>(
            API_ENDPOINTS.UPLOAD,
            formData,
            {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            }
        );
        return response.data.url;
    }

    // Health Check
    async healthCheck(): Promise<HealthCheckResponse> {
        const response = await this.client.get<HealthCheckResponse>(API_ENDPOINTS.HEALTH);
        return response.data;
    }

    async globalSearch(query: string, limit: number = 10): Promise<GlobalSearchResponse> {
        const response = await this.client.post<GlobalSearchResponse>(
            API_ENDPOINTS.AI_SEARCH_GLOBAL,
            { query, limit }
        );
        return response.data;
    }

    async createPlan(docId: string, instruction: string, html: string, model: string = 'groq'): Promise<PlannerResponse> {
        const response = await this.client.post<PlannerResponse>(
            API_ENDPOINTS.AI_PLANNER_CREATE,
            { doc_id: docId, instruction, html, model }
        );
        return response.data;
    }

    async smartEditDocument(
        docId: string,
        html: string,
        instruction: string,
        model: string,
        chatHistory: ChatTurn[],
        context: { cursorPage: number; totalPages: number; selectionText: string },
        signal?: AbortSignal,
    ): Promise<SmartEditResponse> {
        const response = await this.client.post<SmartEditResponse>(
            API_ENDPOINTS.AI_SMART_EDIT,
            {
                doc_id: docId,
                html,
                instruction,
                model,
                chat_history: chatHistory,
                cursor_page: context.cursorPage,
                total_pages: context.totalPages,
                selection_text: context.selectionText,
            },
            { timeout: 90000, signal },
        );
        return response.data;
    }

    async visionAnalyze(
        docId: string,
        imageData: string,
        instruction?: string,
        model: string = 'gemini-flash',
        mimeType: string = 'image/png',
        signal?: AbortSignal,
    ): Promise<VisionAnalyzeResponse> {
        const response = await this.client.post<VisionAnalyzeResponse>(
            API_ENDPOINTS.AI_ANALYZE_VISION,
            {
                doc_id: docId,
                image_data: imageData,
                instruction,
                model,
                image_mime_type: mimeType,
            },
            { timeout: 90000, signal }
        );
        return response.data;
    }
}

// Export singleton instance
export const apiClient = new ApiClient();
