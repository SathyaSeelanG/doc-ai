/**
 * sessionStore.ts
 *
 * Lightweight session management using localStorage.
 * Since there's no auth, we generate a unique sessionId per browser
 * and track which document IDs were created in this session.
 *
 * This lets "Recent Documents" show only YOUR documents, not everyone's.
 */

const SESSION_ID_KEY = 'documate_session_id';
const SESSION_DOCS_KEY = 'documate_session_docs';

/** Get or create a persistent session ID for this browser */
export function getSessionId(): string {
    let id = localStorage.getItem(SESSION_ID_KEY);
    if (!id) {
        id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
        localStorage.setItem(SESSION_ID_KEY, id);
    }
    return id;
}

/** Record a newly created document ID as belonging to this session */
export function addSessionDocument(docId: string): void {
    const existing = getSessionDocumentIds();
    if (!existing.includes(docId)) {
        existing.unshift(docId); // newest first
        // Keep at most 50 recent docs
        const trimmed = existing.slice(0, 50);
        localStorage.setItem(SESSION_DOCS_KEY, JSON.stringify(trimmed));
    }
}

/** Get all document IDs created in this session (newest first) */
export function getSessionDocumentIds(): string[] {
    try {
        const raw = localStorage.getItem(SESSION_DOCS_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

/** Remove a document ID from the session (e.g. after deletion) */
export function removeSessionDocument(docId: string): void {
    const existing = getSessionDocumentIds().filter(id => id !== docId);
    localStorage.setItem(SESSION_DOCS_KEY, JSON.stringify(existing));
}

/** Clear all session data (for "sign out" / reset) */
export function clearSession(): void {
    localStorage.removeItem(SESSION_ID_KEY);
    localStorage.removeItem(SESSION_DOCS_KEY);
}
