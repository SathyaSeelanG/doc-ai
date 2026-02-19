import axios, { AxiosInstance } from 'axios';
import {
    API_BASE_URL,
    API_ENDPOINTS,
    CommandRequest,
    EditInstruction,
    Document,
    ApiResponse,
    RAGStatus,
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
    ShareResponse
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
            timeout: 30000, // 30 seconds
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
        const response = await this.client.post<EditDocumentResponse>(
            API_ENDPOINTS.AI_EDIT_DOCUMENT,
            { doc_id: docId, html, instruction, model }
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
    async getChatHistory(docId: string): Promise<ChatMessage[]> {
        const response = await this.client.get<ChatMessage[]>(
            API_ENDPOINTS.AI_CHAT_HISTORY(docId)
        );
        // Ensure timestamp is properly handled if needed, assuming backend sends ISO string
        return response.data;
    }

    async saveChatMessage(docId: string, role: 'user' | 'assistant', content: string): Promise<ChatMessage> {
        const response = await this.client.post<ChatMessage>(
            API_ENDPOINTS.AI_CHAT_MESSAGE,
            { doc_id: docId, role, content }
        );
        return response.data;
    }

    async ragChatQuery(docId: string, query: string, topK = 5): Promise<{ answer: string; sources: string[]; chunks_used: number }> {
        const response = await this.client.post(
            API_ENDPOINTS.AI_CHAT_QUERY,
            { doc_id: docId, query, top_k: topK }
        );
        return response.data;
    }

    async generateContent(data: GenerateContentRequest): Promise<GenerateContentResponse> {
        const response = await this.client.post<GenerateContentResponse>(
            API_ENDPOINTS.AI_GENERATE_CONTENT,
            data
        );
        return response.data;
    }

    // Documents
    async createDocument(data?: { title?: string; prompt?: string }): Promise<ApiResponse<{ document_id: string }>> {
        const response = await this.client.post<ApiResponse<{ document_id: string }>>(
            API_ENDPOINTS.DOCUMENTS_CREATE,
            data
        );
        return response.data;
    }

    async listDocuments(): Promise<Array<{ id: string; title: string; created_at: string; updated_at: string; elements_count: number }>> {
        const response = await this.client.get<Array<{ id: string; title: string; created_at: string; updated_at: string; elements_count: number }>>(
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

    async indexDocument(docId: string): Promise<RAGStatus> {
        const response = await this.client.post<RAGStatus>(
            API_ENDPOINTS.DOCUMENTS_INDEX(docId)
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
    async healthCheck(): Promise<any> {
        const response = await this.client.get(API_ENDPOINTS.HEALTH);
        return response.data;
    }
}

// Export singleton instance
export const apiClient = new ApiClient();
