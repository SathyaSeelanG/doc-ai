/**
 * DocumentOutline – collapsible left-panel showing H1–H3 headings for
 * quick in-document navigation.
 */
import { Editor } from '@tiptap/react';
import { useEffect, useState } from 'react';
import { ChevronRight, Hash } from 'lucide-react';
import { cn } from '../lib/utils';

interface Heading {
    level: 1 | 2 | 3;
    text: string;
    pos: number;
}

interface DocumentOutlineProps {
    editor: Editor | null;
    className?: string;
}

function extractHeadings(editor: Editor): Heading[] {
    const headings: Heading[] = [];
    editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading' && node.attrs.level <= 3) {
            headings.push({
                level: node.attrs.level as Heading['level'],
                text:  node.textContent || '(empty)',
                pos,
            });
        }
    });
    return headings;
}

function scrollToHeading(editor: Editor, pos: number) {
    editor.chain().focus().setTextSelection(pos + 1).run();

    // Scroll heading DOM element into view
    const dom = editor.view.domAtPos(pos + 1);
    if (dom?.node) {
        const el = dom.node instanceof Element ? dom.node : (dom.node as Text).parentElement;
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

const INDENT = { 1: 'pl-0', 2: 'pl-3', 3: 'pl-6' } as const;
const LEVEL_SIZE = { 1: 'text-sm font-semibold', 2: 'text-xs font-medium', 3: 'text-xs text-muted-foreground' } as const;

export function DocumentOutline({ editor, className }: DocumentOutlineProps) {
    const [headings, setHeadings] = useState<Heading[]>([]);

    useEffect(() => {
        if (!editor) return;

        const update = () => setHeadings(extractHeadings(editor));
        update();

        editor.on('update', update);
        return () => { editor.off('update', update); };
    }, [editor]);

    if (!editor) return null;

    return (
        <aside className={cn('w-56 shrink-0 border-r bg-muted/30 flex flex-col', className)}>
            <div className="flex items-center gap-1.5 px-3 py-2.5 border-b">
                <Hash className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-semibold">Outline</span>
            </div>

            {headings.length === 0 ? (
                <p className="text-xs text-muted-foreground px-3 py-4">
                    No headings yet. Add H1–H3 headings to build an outline.
                </p>
            ) : (
                <nav className="flex-1 overflow-y-auto py-2 px-2 space-y-0.5">
                    {headings.map((h, i) => (
                        <button
                            key={i}
                            className={cn(
                                'w-full text-left truncate rounded px-2 py-1 hover:bg-muted transition-colors',
                                INDENT[h.level],
                                LEVEL_SIZE[h.level],
                            )}
                            onClick={() => scrollToHeading(editor, h.pos)}
                            title={h.text}
                        >
                            <ChevronRight className={cn('inline-block h-3 w-3 mr-1 text-muted-foreground', h.level === 1 ? 'opacity-0' : '')} />
                            {h.text}
                        </button>
                    ))}
                </nav>
            )}
        </aside>
    );
}
