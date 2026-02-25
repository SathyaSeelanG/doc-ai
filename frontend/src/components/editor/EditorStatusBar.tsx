/**
 * EditorStatusBar – single slim bar at the bottom of the editor.
 * Merges what used to be two separate footer bars into one compact line:
 *   LEFT:  words · chars · reading time · RAG status · auto-save
 *   RIGHT: save status
 */
import { Editor } from '@tiptap/react';
import { useMemo } from 'react';
import { CheckCircle2, Clock, Cpu, Sparkles, Workflow } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDocumentStore } from '@/stores/documentStore';

interface EditorStatusBarProps {
    editor: Editor | null;
    lastSaved: Date | null;
    className?: string;
}

function formatSaveTime(date: Date | null): string {
    if (!date) return 'Unsaved';
    const diffMs = Date.now() - date.getTime();
    const diffMins = Math.floor(diffMs / 60_000);
    if (diffMins < 1) return 'Saved just now';
    if (diffMins === 1) return 'Saved 1 min ago';
    return `Saved ${diffMins} mins ago`;
}

function readingTime(words: number): string {
    const mins = Math.ceil(words / 200);
    return mins <= 1 ? '<1 min' : `${mins} min`;
}

export function EditorStatusBar({ editor, lastSaved, className }: EditorStatusBarProps) {
    const wordCount = useDocumentStore((s) => s.wordCount);
    const charCount = useDocumentStore((s) => s.characterCount);
    const ragStatus = useDocumentStore((s) => s.ragStatus);
    const lastAuditEntry = useDocumentStore((s) => s.auditLog[s.auditLog.length - 1]);

    const { pageCount, lineCount } = useMemo(() => {
        if (!editor) return { pageCount: 0, lineCount: 0 };
        let lines = 0;
        editor.state.doc.forEach((pageNode) => {
            if (pageNode.type.name === 'page') {
                pageNode.forEach((child) => {
                    if (['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote'].includes(child.type.name)) {
                        lines++;
                    }
                });
            }
        });
        return { pageCount: editor.state.doc.childCount, lineCount: lines };
    }, [editor?.state.doc]);

    const ragLabel = useMemo(() => {
        switch (ragStatus?.status) {
            case 'ready': return { text: 'Indexed', color: 'text-emerald-600' };
            case 'indexing': return { text: 'Indexing…', color: 'text-amber-500 animate-pulse' };
            case 'error': return { text: 'Index error', color: 'text-destructive' };
            default: return { text: 'Not indexed', color: 'text-muted-foreground/50' };
        }
    }, [ragStatus?.status]);

    return (
        <div className={cn(
            'flex items-center gap-3 px-4 h-6 text-[10px] text-muted-foreground/70 border-t bg-muted/10 select-none print:hidden font-medium',
            className,
        )}>
            {/* Words · chars */}
            <span>{wordCount.toLocaleString()} words</span>
            <span className="opacity-20">·</span>
            <span>{charCount.toLocaleString()} chars</span>
            <span className="opacity-20">·</span>

            {/* Page count · line count */}
            {pageCount > 0 && (
                <>
                    <span>{pageCount} {pageCount === 1 ? 'page' : 'pages'}</span>
                    <span className="opacity-20">·</span>
                    <span>{lineCount.toLocaleString()} lines</span>
                    <span className="opacity-20">·</span>
                </>
            )}

            {/* Reading time */}
            <span className="flex items-center gap-0.5">
                <Clock className="h-2.5 w-2.5" />
                {readingTime(wordCount)}
            </span>
            <span className="opacity-20">·</span>

            {/* RAG */}
            <span className={cn('flex items-center gap-0.5', ragLabel.color)}>
                <Cpu className="h-2.5 w-2.5" />
                {ragLabel.text}
            </span>
            <span className="opacity-20">·</span>

            {/* Last AI Action */}
            {lastAuditEntry && (
                <>
                    <span className="flex items-center gap-1 text-orange-600/70 font-bold uppercase tracking-widest text-[8px] animate-in fade-in duration-500">
                        <Workflow className="h-2.5 w-2.5" />
                        Last Action: {lastAuditEntry.command.slice(0, 25)}{lastAuditEntry.command.length > 25 ? '…' : ''}
                    </span>
                    <span className="opacity-20">·</span>
                </>
            )}

            {/* Engine label */}
            <span className="flex items-center gap-0.5 text-purple-500/70">
                <Sparkles className="h-2.5 w-2.5" />
                DocuMate v1.0
            </span>

            {/* Spacer */}
            <span className="flex-1" />

            {/* Save status */}
            <span className="flex items-center gap-1">
                <CheckCircle2 className={cn('h-2.5 w-2.5', lastSaved ? 'text-emerald-500' : 'text-muted-foreground/40')} />
                {formatSaveTime(lastSaved)}
            </span>
        </div>
    );
}
