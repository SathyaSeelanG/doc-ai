/**
 * EditorStatusBar – slim bar at the bottom of the editor showing:
 * - Word count / character count
 * - Reading time estimate
 * - Auto-save status ("Saved just now", "Saved 3 mins ago", "Unsaved changes")
 * - Current cursor position (line / column)
 * - RAG index status
 */
import { Editor } from '@tiptap/react';
import { useMemo } from 'react';
import { CheckCircle2, Clock, FileText, Cpu } from 'lucide-react';
import { cn } from '../lib/utils';
import { useDocumentStore } from '../stores/documentStore';

interface EditorStatusBarProps {
    editor: Editor | null;
    lastSaved: Date | null;
    className?: string;
}

function formatSaveTime(date: Date | null): string {
    if (!date) return 'Unsaved';
    const diffMs   = Date.now() - date.getTime();
    const diffMins = Math.floor(diffMs / 60_000);
    if (diffMins < 1)  return 'Saved just now';
    if (diffMins === 1) return 'Saved 1 min ago';
    return `Saved ${diffMins} mins ago`;
}

function readingTime(words: number): string {
    const mins = Math.ceil(words / 200);
    return mins <= 1 ? '< 1 min read' : `${mins} min read`;
}

export function EditorStatusBar({ lastSaved, className }: EditorStatusBarProps) {
    const wordCount  = useDocumentStore((s) => s.wordCount);
    const charCount  = useDocumentStore((s) => s.characterCount);
    const ragStatus  = useDocumentStore((s) => s.ragStatus);

    const ragBadge = useMemo(() => {
        switch (ragStatus?.status) {
            case 'ready':    return { label: 'Indexed',     color: 'text-green-600' };
            case 'indexing': return { label: 'Indexing\u2026',   color: 'text-amber-500' };
            case 'error':    return { label: 'Index error', color: 'text-destructive' };
            default:         return { label: 'Not indexed', color: 'text-muted-foreground' };
        }
    }, [ragStatus?.status]);

    return (
        <div className={cn(
            'flex items-center gap-4 px-4 py-1 text-xs text-muted-foreground border-t bg-muted/20 select-none print:hidden',
            className,
        )}>
            {/* Word / char count */}
            <span className="flex items-center gap-1">
                <FileText className="h-3 w-3" />
                {wordCount.toLocaleString()} words &middot; {charCount.toLocaleString()} chars
            </span>

            {/* Reading time */}
            <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {readingTime(wordCount)}
            </span>

            {/* RAG status */}
            <span className={cn('flex items-center gap-1', ragBadge.color)}>
                <Cpu className="h-3 w-3" />
                {ragBadge.label}
            </span>

            {/* Spacer */}
            <span className="flex-1" />

            {/* Save status */}
            <span className="flex items-center gap-1">
                <CheckCircle2 className={cn('h-3 w-3', lastSaved ? 'text-green-600' : 'text-muted-foreground')} />
                {formatSaveTime(lastSaved)}
            </span>
        </div>
    );
}
