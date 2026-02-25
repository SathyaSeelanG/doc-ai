/**
 * CommandPalette — Ctrl/Cmd+K keyboard-driven command hub.
 *
 * Groups:
 *   Navigate   — jump to page by number
 *   Document   — save, undo, redo, print, export, share, history, page setup
 *   View       — toggle toolbar, outline, AI sidebar
 *   AI Actions — quick AI commands that open the sidebar with a preset prompt
 *   Help       — keyboard shortcuts dialog
 */
import { useEffect, useCallback, useRef } from 'react';
import { Command } from 'cmdk';
import { Editor } from '@tiptap/react';
import {
    Save, Undo2, Redo2, Printer, Download, Share2, History,
    Settings, Sparkles, PanelTop, Hash, Search, Keyboard,
    FileText, Wand2, BookOpen, AlignLeft, ListTodo, BarChart2,
} from 'lucide-react';
import { useEditorStore } from '@/stores/editorStore';
import { useDocumentStore } from '@/stores/documentStore';
import { cn } from '@/lib/utils';

interface CommandPaletteProps {
    editor: Editor | null;
}

interface PaletteItem {
    id: string;
    label: string;
    group: string;
    icon: React.ReactNode;
    shortcut?: string;
    action: () => void;
}

export function CommandPalette({ editor }: CommandPaletteProps) {
    const {
        isCommandPaletteOpen, setCommandPaletteOpen,
        toggleSidebar, toggleToolbar, toggleOutline,
        setExportOpen, setShareOpen, setVersionHistoryOpen,
        setPageSetupOpen, setFindReplaceOpen, setKbShortcutsOpen,
        setSidebarOpen, setPendingSidebarInstruction,
    } = useEditorStore();
    const { saveToBackend, popUndo, popRedo, pushRedo, pushUndo, documentJson } = useDocumentStore();

    const inputRef = useRef<HTMLInputElement>(null);

    // Focus input when palette opens
    useEffect(() => {
        if (isCommandPaletteOpen) {
            setTimeout(() => inputRef.current?.focus(), 10);
        }
    }, [isCommandPaletteOpen]);

    const close = useCallback(() => setCommandPaletteOpen(false), [setCommandPaletteOpen]);

    const run = useCallback((action: () => void) => {
        close();
        // Tiny delay so dialog closes before action fires (prevents focus fight)
        setTimeout(action, 50);
    }, [close]);

    const aiPrompt = useCallback((prompt: string) => {
        run(() => {
            setSidebarOpen(true);
            setPendingSidebarInstruction(prompt);
        });
    }, [run, setSidebarOpen, setPendingSidebarInstruction]);

    const items: PaletteItem[] = [
        // ── Document ───────────────────────────────────────────────────────
        {
            id: 'save', group: 'Document', label: 'Save document',
            icon: <Save className="h-4 w-4" />, shortcut: '⌘S',
            action: () => run(() => saveToBackend(true)),
        },
        {
            id: 'undo', group: 'Document', label: 'Undo',
            icon: <Undo2 className="h-4 w-4" />, shortcut: '⌘Z',
            action: () => run(() => {
                const prev = popUndo();
                if (prev) { pushRedo(documentJson); useDocumentStore.getState().setDocumentJson(prev, false); }
            }),
        },
        {
            id: 'redo', group: 'Document', label: 'Redo',
            icon: <Undo2 className="h-4 w-4 scale-x-[-1]" />, shortcut: '⌘⇧Z',
            action: () => run(() => {
                const next = popRedo();
                if (next) { pushUndo(documentJson); useDocumentStore.getState().setDocumentJson(next, false); }
            }),
        },
        {
            id: 'print', group: 'Document', label: 'Print document',
            icon: <Printer className="h-4 w-4" />, shortcut: '⌘P',
            action: () => run(() => window.print()),
        },
        {
            id: 'export', group: 'Document', label: 'Export document…',
            icon: <Download className="h-4 w-4" />,
            action: () => run(() => setExportOpen(true)),
        },
        {
            id: 'share', group: 'Document', label: 'Share document…',
            icon: <Share2 className="h-4 w-4" />,
            action: () => run(() => setShareOpen(true)),
        },
        {
            id: 'history', group: 'Document', label: 'Version history…',
            icon: <History className="h-4 w-4" />,
            action: () => run(() => setVersionHistoryOpen(true)),
        },
        {
            id: 'page-setup', group: 'Document', label: 'Page setup…',
            icon: <Settings className="h-4 w-4" />,
            action: () => run(() => setPageSetupOpen(true)),
        },
        {
            id: 'find', group: 'Document', label: 'Find & Replace',
            icon: <Search className="h-4 w-4" />, shortcut: '⌘F',
            action: () => run(() => setFindReplaceOpen(true)),
        },

        // ── View ───────────────────────────────────────────────────────────
        {
            id: 'toggle-toolbar', group: 'View', label: 'Toggle formatting toolbar',
            icon: <PanelTop className="h-4 w-4" />,
            action: () => run(toggleToolbar),
        },
        {
            id: 'toggle-outline', group: 'View', label: 'Toggle document outline',
            icon: <Hash className="h-4 w-4" />,
            action: () => run(toggleOutline),
        },
        {
            id: 'toggle-ai', group: 'View', label: 'Toggle AI Co-Pilot sidebar',
            icon: <Sparkles className="h-4 w-4" />, shortcut: '⌘⇧A',
            action: () => run(toggleSidebar),
        },

        // ── Format (editor commands) ────────────────────────────────────────
        {
            id: 'fmt-h1', group: 'Format', label: 'Heading 1',
            icon: <FileText className="h-4 w-4" />,
            action: () => run(() => editor?.chain().focus().toggleHeading({ level: 1 }).run()),
        },
        {
            id: 'fmt-h2', group: 'Format', label: 'Heading 2',
            icon: <FileText className="h-4 w-4 opacity-75" />,
            action: () => run(() => editor?.chain().focus().toggleHeading({ level: 2 }).run()),
        },
        {
            id: 'fmt-bullet', group: 'Format', label: 'Bulleted list',
            icon: <ListTodo className="h-4 w-4" />,
            action: () => run(() => editor?.chain().focus().toggleBulletList().run()),
        },
        {
            id: 'fmt-ordered', group: 'Format', label: 'Numbered list',
            icon: <ListTodo className="h-4 w-4" />,
            action: () => run(() => editor?.chain().focus().toggleOrderedList().run()),
        },
        {
            id: 'fmt-table', group: 'Format', label: 'Insert table (3×3)',
            icon: <BarChart2 className="h-4 w-4" />,
            action: () => run(() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()),
        },
        {
            id: 'fmt-clear', group: 'Format', label: 'Clear formatting',
            icon: <AlignLeft className="h-4 w-4" />,
            action: () => run(() => editor?.chain().focus().unsetAllMarks().clearNodes().run()),
        },

        // ── AI Actions ─────────────────────────────────────────────────────
        {
            id: 'ai-improve', group: 'AI', label: 'AI: Improve writing',
            icon: <Wand2 className="h-4 w-4 text-indigo-500" />,
            action: () => aiPrompt('Improve the writing quality, clarity, and flow of this document.'),
        },
        {
            id: 'ai-shorten', group: 'AI', label: 'AI: Make it shorter',
            icon: <Wand2 className="h-4 w-4 text-indigo-500" />,
            action: () => aiPrompt('Make this document more concise. Reduce length by ~30% without losing key points.'),
        },
        {
            id: 'ai-expand', group: 'AI', label: 'AI: Expand with detail',
            icon: <Wand2 className="h-4 w-4 text-indigo-500" />,
            action: () => aiPrompt('Expand this document with more detail, examples, and explanation.'),
        },
        {
            id: 'ai-summarize', group: 'AI', label: 'AI: Summarize document',
            icon: <BookOpen className="h-4 w-4 text-indigo-500" />,
            action: () => aiPrompt('Summarize this document in 3-5 bullet points.'),
        },
        {
            id: 'ai-proofread', group: 'AI', label: 'AI: Proofread & fix grammar',
            icon: <Wand2 className="h-4 w-4 text-indigo-500" />,
            action: () => aiPrompt('Proofread and fix all grammar, spelling, and punctuation errors.'),
        },
        {
            id: 'ai-toc', group: 'AI', label: 'AI: Generate table of contents',
            icon: <Hash className="h-4 w-4 text-indigo-500" />,
            action: () => aiPrompt('Generate a table of contents based on the headings in this document and insert it at the top.'),
        },

        // ── Help ───────────────────────────────────────────────────────────
        {
            id: 'shortcuts', group: 'Help', label: 'Keyboard shortcuts',
            icon: <Keyboard className="h-4 w-4" />, shortcut: '⌘/',
            action: () => run(() => setKbShortcutsOpen(true)),
        },
    ];

    if (!isCommandPaletteOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/40 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={(e) => { if (e.target === e.currentTarget) close(); }}
            onKeyDown={(e) => { if (e.key === 'Escape') close(); }}
        >
            <div
                className="w-full max-w-[580px] mx-4 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200/60 dark:border-slate-700 overflow-hidden animate-in zoom-in-95 slide-in-from-top-4 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                <Command className="[&_[cmdk-input-wrapper]]:border-b [&_[cmdk-input-wrapper]]:border-slate-100" shouldFilter>
                    {/* Search input */}
                    <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
                        <Search className="h-4 w-4 text-slate-400 shrink-0" />
                        <Command.Input
                            ref={inputRef}
                            placeholder="Search commands…"
                            className="flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400 text-slate-900 dark:text-slate-100"
                        />
                        <kbd className="text-[10px] font-mono bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded border border-slate-200">ESC</kbd>
                    </div>

                    <Command.List className="max-h-[400px] overflow-y-auto py-2 px-1 scrollbar-thin scrollbar-thumb-slate-200">
                        <Command.Empty className="py-8 text-center text-sm text-slate-400">
                            No commands found.
                        </Command.Empty>

                        {['Document', 'View', 'Format', 'AI', 'Help'].map((group) => {
                            const groupItems = items.filter((item) => item.group === group);
                            return (
                                <Command.Group
                                    key={group}
                                    heading={group}
                                    className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-black [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-slate-400"
                                >
                                    {groupItems.map((item) => (
                                        <Command.Item
                                            key={item.id}
                                            value={`${item.group} ${item.label}`}
                                            onSelect={() => item.action()}
                                            className={cn(
                                                'flex items-center gap-3 px-3 py-2 rounded-lg text-sm cursor-pointer transition-colors',
                                                'text-slate-700 dark:text-slate-300',
                                                'data-[selected=true]:bg-indigo-50 data-[selected=true]:text-indigo-700',
                                                'hover:bg-slate-50',
                                            )}
                                        >
                                            <span className="text-slate-400 data-[selected=true]:text-indigo-500 shrink-0">
                                                {item.icon}
                                            </span>
                                            <span className="flex-1">{item.label}</span>
                                            {item.shortcut && (
                                                <kbd className="text-[10px] font-mono bg-slate-100 text-slate-400 px-1.5 py-0.5 rounded border border-slate-200 shrink-0">
                                                    {item.shortcut}
                                                </kbd>
                                            )}
                                        </Command.Item>
                                    ))}
                                </Command.Group>
                            );
                        })}
                    </Command.List>

                    {/* Footer */}
                    <div className="flex items-center justify-between px-4 py-2 border-t border-slate-100 bg-slate-50/50">
                        <span className="text-[10px] text-slate-400 flex items-center gap-1.5">
                            <kbd className="font-mono bg-white border border-slate-200 rounded px-1">↑↓</kbd> navigate
                            <kbd className="font-mono bg-white border border-slate-200 rounded px-1 ml-1">↵</kbd> select
                        </span>
                        <span className="text-[10px] text-slate-400">
                            <kbd className="font-mono bg-white border border-slate-200 rounded px-1">⌘K</kbd> to open
                        </span>
                    </div>
                </Command>
            </div>
        </div>
    );
}
