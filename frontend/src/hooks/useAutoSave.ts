import { useEffect, useRef, useState } from 'react';
import type { Content } from '@tiptap/react';
import type { PageSettings } from '@/stores/documentStore';

interface UseAutoSaveOptions {
    documentId: string | null;
    documentJson: Content;
    pageSettings: PageSettings;
    saveToBackend: () => void;
    debounceMs?: number;
}

/**
 * Debounces document saves to the backend.
 * Returns lastSaved timestamp so the status bar can show "Saved X minutes ago".
 */
export function useAutoSave({
    documentId,
    documentJson,
    pageSettings,
    saveToBackend,
    debounceMs = 3000,
}: UseAutoSaveOptions) {
    const [lastSaved, setLastSaved] = useState<Date | null>(null);
    const saveRef = useRef(saveToBackend);
    saveRef.current = saveToBackend;

    useEffect(() => {
        if (!documentId) return;

        const timer = setTimeout(() => {
            // Write draft to localStorage before attempting the save.
            // This lets loadDocument detect unsaved work after a crash.
            try {
                localStorage.setItem(
                    `documate_draft_${documentId}`,
                    JSON.stringify({ json: documentJson, timestamp: Date.now() })
                );
            } catch {
                // localStorage full or unavailable — skip silently
            }
            saveRef.current();
            setLastSaved(new Date());
        }, debounceMs);

        return () => clearTimeout(timer);
    }, [documentId, documentJson, pageSettings, debounceMs]);

    return { lastSaved };
}
