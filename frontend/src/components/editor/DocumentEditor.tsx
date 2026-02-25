import React, { useEffect, useState, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import { useAutoSave } from '@/hooks/useAutoSave';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { EditorToolbar } from './EditorToolbar';
import { DocumentOutline } from './DocumentOutline';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { ExportDialog } from '@/components/dialogs/ExportDialog';
import { FindReplaceDialog } from '@/components/dialogs/FindReplaceDialog';
import { PageSetupDialog } from '@/components/dialogs/PageSetupDialog';
import { ShareDialog } from '@/components/dialogs/ShareDialog';
import { VersionHistoryDialog } from '@/components/dialogs/VersionHistoryDialog';
import { KeyboardShortcutsDialog } from '@/components/dialogs/KeyboardShortcutsDialog';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Link from '@tiptap/extension-link';
import Highlight from '@tiptap/extension-highlight';
import Placeholder from '@tiptap/extension-placeholder';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';

// Custom Extensions from @/extensions
import { Doc } from '@/extensions/Doc';
import { Page } from '@/extensions/Page';
import { PageBreak } from '@/extensions/PageBreak';
import { SlashCommand, suggestionOptions } from '@/extensions/SlashCommand';
import { FontSize } from '@/extensions/FontSize';
import { Indent } from '@/extensions/Indent';
import { LineHeight } from '@/extensions/LineHeight';
import { Review } from '@/extensions/Review';
import { Diagram } from '@/extensions/Diagram';
import { ImageResize } from '@/extensions/ImageResize';
import { ChartExtension } from '@/extensions/Chart';
import { Mathematics } from '@/extensions/Mathematics';

// Components
import { TableBubbleMenu } from './tiptap/TableBubbleMenu';
import { BubbleMenu } from './tiptap/BubbleMenu';
import { FloatingAIToolbar } from './FloatingAIToolbar';
import { ReviewFloatingToolbar } from './ReviewFloatingToolbar';
import { EditorStatusBar } from './EditorStatusBar';
import { AISidebar } from '@/components/layout/AISidebar';
import {
    ResizableHandle,
    ResizablePanel,
    ResizablePanelGroup,
} from "@/components/ui/resizable";

// Stores & Utils
import { useDocumentStore } from '@/stores/documentStore';
import { useEditorStore } from '@/stores/editorStore';
import { cn } from '@/lib/utils';
import { apiClient } from '@/lib/api';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Sparkles, Loader2, Wand2, Check, X, RotateCcw } from 'lucide-react';

interface DocumentEditorProps {
    content?: string;
    onUpdate?: (html: string) => void;
}

// PAGE_BREAK_PATTERN: tolerant of whitespace/quotes variants (fix from claude.md §1.2)
const PAGE_BREAK_PATTERN = /<hr[^>]*class=["']page-break["'][^>]*\/?>/gi;

/** Wrap raw HTML (with <hr class="page-break"> separators) into TipTap page divs */
function wrapRawHtmlInPages(html: string): string {
    if (html.includes('data-type="page"') || html.includes("data-type='page'")) {
        return html; // already wrapped
    }
    const parts = html.split(PAGE_BREAK_PATTERN);
    return parts
        .map(p => p.trim())
        .filter(p => p.length > 0)
        .map(p => `<div data-type="page">${p}</div>`)
        .join('');
}

import { useLocation } from 'react-router-dom';

export function DocumentEditor({ content: contentProp, onUpdate: onUpdateProp }: DocumentEditorProps = {}) {
    const location = useLocation();
    const { documentId, documentJson, pageSettings, setDocumentJson, saveToBackend } = useDocumentStore();
    const {
        isSidebarOpen, setSidebarOpen, totalPages, setTotalPages, selectedModel,
        pendingRawHtml, setPendingRawHtml, isToolbarOpen,
        isExportOpen, setExportOpen,
        isFindReplaceOpen, setFindReplaceOpen,
        isPageSetupOpen, setPageSetupOpen,
        isShareOpen, setShareOpen,
        isVersionHistoryOpen, setVersionHistoryOpen,
        isKbShortcutsOpen, setKbShortcutsOpen,
        isOutlineOpen,
        isCommandPaletteOpen, setCommandPaletteOpen,
        toggleSidebar, toggleOutline,
    } = useEditorStore();
    const { lastSaved } = useAutoSave({ documentId, documentJson, pageSettings, saveToBackend });

    // Global keyboard shortcuts
    useKeyboardShortcuts({
        onCommandPalette: () => setCommandPaletteOpen(true),
        onFindReplace: () => setFindReplaceOpen(true),
        onAIToggle: toggleSidebar,
        onOutlineToggle: toggleOutline,
        onShortcutsHelp: () => setKbShortcutsOpen(true),
    });

    const [isContinuing, setIsContinuing] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [generationTopic, setGenerationTopic] = useState('');
    const magicAbortControllerRef = useRef<AbortController | null>(null);

    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                undoRedo: {},
                document: false, // We use our own Doc/Page structure
                link: false,      // Added manually with custom config below
                underline: false, // Added manually below
            }),
            Doc,
            Page,
            Underline,
            TextAlign.configure({
                types: ['heading', 'paragraph'],
            }),
            Link.configure({
                openOnClick: false,
            }),
            Highlight.configure({
                multicolor: true,
            }),
            Placeholder.configure({
                placeholder: 'Start writing your masterpiece...',
            }),
            Table.configure({
                resizable: true,
            }),
            TableRow,
            TableHeader,
            TableCell,
            FontSize,
            Indent,
            LineHeight,
            PageBreak,
            Review,
            Diagram,
            ImageResize,
            ChartExtension,
            Mathematics,
            SlashCommand.configure({
                suggestion: suggestionOptions,
            }),
        ],
        content: contentProp ?? documentJson,
        onUpdate: ({ editor }) => {
            const html = editor.getHTML();
            if (onUpdateProp) onUpdateProp(html);
            // Always sync back to the store so undo/redo and auto-save work
            setDocumentJson(editor.getJSON(), false);
            const pages = editor.state.doc.childCount;
            if (pages !== totalPages) setTotalPages(pages);
        },
        editorProps: {
            attributes: {
                class: 'prose prose-slate prose-sm focus:outline-none max-w-none min-h-[800px]',
            },
        },
    });

    // Handle Streaming Generation from Home Page
    useEffect(() => {
        if (!editor || !location.state?.pendingPrompt || isGenerating) return;

        const prompt = location.state.pendingPrompt;
        const model = location.state.model || 'groq';

        // Clear state so it doesn't run again on re-render
        window.history.replaceState({}, document.title);

        const runGeneration = async () => {
            setIsGenerating(true);
            setGenerationTopic(prompt);

            // Clear editor for fresh generation
            editor.commands.setContent('<div data-type="page"></div>');

            let fullHtml = '';

            try {
                await apiClient.streamGenerateContent(
                    {
                        topic: prompt,
                        action: 'document',
                        model,
                        tone: 'professional',
                        count: 1,
                        doc_type: 'general'
                    },
                    (token) => {
                        fullHtml += token;
                        // For streaming, we need to handle HTML fragments. 
                        // Tiptap's insertContent is great but we want to replace the whole content or append.
                        // Wrapping in pages if needed
                        const wrapped = wrapRawHtmlInPages(fullHtml);
                        editor.commands.setContent(wrapped);
                    },
                    async () => {
                        setIsGenerating(false);
                        toast.success('Document Generated! ✨');
                        // Save the final result
                        await saveToBackend();
                    },
                    (err) => {
                        console.error('Generation Error:', err);
                        setIsGenerating(false);
                        toast.error('AI generation was interrupted');
                    }
                );
            } catch (err) {
                console.error('Failed to start generation:', err);
                setIsGenerating(false);
            }
        };

        runGeneration();
    }, [editor, location.state, isGenerating]);

    // Apply pending raw HTML (AI-generated content, set by documentStore.loadDocument)
    useEffect(() => {
        if (!editor || !pendingRawHtml) return;
        const wrapped = wrapRawHtmlInPages(pendingRawHtml);
        editor.commands.setContent(wrapped);
        setPendingRawHtml(null);
    }, [pendingRawHtml, editor, setPendingRawHtml]);

    // Sync external documentJson changes (undo/redo, AI edits) into the editor.
    // Skip when we are the source of the change (JSON equality check prevents loops).
    useEffect(() => {
        if (!editor || contentProp || isGenerating) return; // prop-driven mode: caller owns content
        const editorJson = JSON.stringify(editor.getJSON());
        const storeJson = JSON.stringify(documentJson);
        if (editorJson !== storeJson) {
            editor.commands.setContent(documentJson);
        }
    }, [documentJson, editor, contentProp, isGenerating]);

    if (!editor) return null;

    return (
        <div className="flex flex-col h-full bg-[#dde1e7] overflow-hidden relative">
            {/* ── Magic Generation Overlay ────────── */}
            {isGenerating && (
                <div className="absolute inset-0 z-[100] flex items-center justify-center bg-white/80 backdrop-blur-md animate-in fade-in duration-500">
                    <div className="max-w-md w-full px-8 py-12 bg-white rounded-3xl shadow-[0_32px_64px_-16px_rgba(124,58,237,0.2)] border border-purple-100 flex flex-col items-center gap-8 relative overflow-hidden group">
                        {/* Background shimmer */}
                        <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 via-transparent to-indigo-500/5 opacity-50" />
                        <div className="absolute -top-24 -right-24 w-48 h-48 bg-purple-500/10 rounded-full blur-3xl animate-pulse" />
                        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl animate-pulse delay-700" />

                        <div className="relative h-20 w-20 flex items-center justify-center">
                            <div className="absolute inset-0 rounded-full border-4 border-purple-100 animate-[ping_3s_infinite]" />
                            <div className="absolute inset-0 rounded-full border-t-4 border-purple-600 animate-spin" />
                            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-700 flex items-center justify-center text-white shadow-xl rotate-12 group-hover:rotate-0 transition-transform duration-500">
                                <Sparkles className="h-6 w-6 animate-pulse" />
                            </div>
                        </div>

                        <div className="relative text-center space-y-3">
                            <h2 className="text-2xl font-black tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-purple-600 to-indigo-700">
                                Magic Workspace
                            </h2>
                            <p className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em] leading-none">
                                Crafting your document
                            </p>
                            <div className="pt-4 flex flex-col items-center gap-1.5">
                                <span className="text-xs font-medium text-slate-500 px-4 py-1.5 rounded-full bg-slate-50 border border-slate-100">
                                    "{generationTopic.length > 40 ? generationTopic.slice(0, 37) + '...' : generationTopic}"
                                </span>
                                <div className="flex items-center gap-2 mt-2">
                                    <div className="flex gap-0.5">
                                        <div className="h-1 w-1 bg-purple-600 rounded-full animate-bounce [animation-delay:-0.3s]" />
                                        <div className="h-1 w-1 bg-purple-600 rounded-full animate-bounce [animation-delay:-0.15s]" />
                                        <div className="h-1 w-1 bg-purple-600 rounded-full animate-bounce" />
                                    </div>
                                    <span className="text-[10px] font-black text-purple-600 uppercase tracking-widest">Streaming Tokens</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Document toolbar (visible when isToolbarOpen) ────────── */}
            {isToolbarOpen && editor && (
                <EditorToolbar
                    editor={editor}
                    onFindToggle={() => setFindReplaceOpen(true)}
                    onPageSetup={() => setPageSetupOpen(true)}
                    onExport={() => setExportOpen(true)}
                    onShare={() => setShareOpen(true)}
                    onHistory={() => setVersionHistoryOpen(true)}
                />
            )}
            <ResizablePanelGroup direction="horizontal" className="flex-1">
                {/* ── Outline panel ───────────────────────────── */}
                {isOutlineOpen && (
                    <>
                        <DocumentOutline editor={editor} />
                        <div className="w-px bg-slate-100 shrink-0" />
                    </>
                )}
                <ResizablePanel defaultSize={72} minSize={30}>
                    <div className="h-full overflow-y-auto scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-transparent">
                        <div className="max-w-[850px] mx-auto py-12 px-8 min-h-full">
                            <div className="relative editor-page-container">

                                <BubbleMenu editor={editor} options={{ placement: 'top' }} className="flex items-center gap-0.5 bg-white border border-slate-200 shadow-xl rounded-lg p-1 animate-in fade-in zoom-in-95 duration-200">
                                    <Button variant="ghost" size="sm"
                                        onClick={() => editor.chain().focus().toggleBold().run()}
                                        className={cn("h-7 w-7 p-0 font-bold text-xs", editor.isActive('bold') && "bg-slate-100 text-indigo-600")}>
                                        B
                                    </Button>
                                    <Button variant="ghost" size="sm"
                                        onClick={() => editor.chain().focus().toggleItalic().run()}
                                        className={cn("h-7 w-7 p-0 italic text-xs", editor.isActive('italic') && "bg-slate-100 text-indigo-600")}>
                                        I
                                    </Button>
                                    <Button variant="ghost" size="sm"
                                        onClick={() => editor.chain().focus().toggleUnderline().run()}
                                        className={cn("h-7 w-7 p-0 underline text-xs", editor.isActive('underline') && "bg-slate-100 text-indigo-600")}>
                                        U
                                    </Button>
                                    <div className="w-px h-4 bg-slate-200 mx-1" />
                                    <Button variant="ghost" size="sm"
                                        onClick={() => {
                                            const { from, to, empty } = editor.state.selection;
                                            const text = empty ? '' : editor.state.doc.textBetween(from, to, ' ');
                                            setSidebarOpen(true);
                                            if (text) {
                                                useEditorStore.getState().setPendingSidebarInstruction(`/edit ${text} `);
                                            }
                                        }}
                                        className="h-7 px-2 text-[9px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-1.5">
                                        <Sparkles className="h-3 w-3" />
                                        Ask AI
                                    </Button>
                                </BubbleMenu>

                                <FloatingAIToolbar editor={editor} />
                                <ReviewFloatingToolbar editor={editor} />
                                <TableBubbleMenu editor={editor} />
                                <EditorContent editor={editor} />

                                {/* Magic Continue Button */}
                                <div className="mt-12 mb-20 flex flex-col items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-1000">
                                    <div className="h-px w-24 bg-gradient-to-r from-transparent via-slate-200 to-transparent" />
                                    <button
                                        onClick={async () => {
                                            if (!documentId) return;

                                            if (isContinuing) {
                                                // 🛑 STOP LOGIC: Fire the abort signal and reset
                                                magicAbortControllerRef.current?.abort();
                                                magicAbortControllerRef.current = null;
                                                return;
                                            }

                                            setIsContinuing(true);
                                            const abortCtrl = new AbortController();
                                            magicAbortControllerRef.current = abortCtrl;

                                            try {
                                                const currentHtml = editor.getHTML();
                                                const reviewId = crypto.randomUUID();

                                                // 1. Mark the start position for the continuation
                                                editor.commands.focus('end');
                                                const startPos = editor.state.doc.content.size - 2; // Near the end

                                                let fullContinuation = '';

                                                await apiClient.streamSmartEditDocument(
                                                    {
                                                        doc_id: documentId,
                                                        html: currentHtml,
                                                        instruction: "Continue the document naturally. Add 1-2 relevant paragraphs at the end.",
                                                        model: selectedModel,
                                                        chat_history: [],
                                                        cursor_page: totalPages,
                                                        total_pages: totalPages,
                                                        selection_text: ''
                                                    },
                                                    (token) => {
                                                        fullContinuation += token;

                                                        // Update the editor by replacing the range from startPos to current end
                                                        editor.commands.command(({ tr, state }) => {
                                                            const reviewMark = state.schema.marks.review.create({ id: reviewId });
                                                            const content = state.schema.text(fullContinuation, [reviewMark]);
                                                            tr.replaceWith(startPos, tr.doc.content.size - 2, content);
                                                            return true;
                                                        });
                                                    },
                                                    async () => {
                                                        setIsContinuing(false);
                                                        magicAbortControllerRef.current = null;
                                                        toast.success('Magic continuation complete! ✨');
                                                        await saveToBackend();
                                                    },
                                                    (err) => {
                                                        console.error('Magic Continue Stopped/Error:', err);
                                                        setIsContinuing(false);
                                                        magicAbortControllerRef.current = null;

                                                        // If it was an intentional user stop (abortion)
                                                        if (err === 'aborted' || String(err).includes('AbortError')) {
                                                            // Optional: Clean up the partial continuation on stop
                                                            editor.commands.command(({ tr }) => {
                                                                tr.replaceWith(startPos, tr.doc.content.size - 2, []);
                                                                return true;
                                                            });
                                                            toast.info('Generation stopped');
                                                        } else {
                                                            toast.error('Magic continuation failed');
                                                        }
                                                    },
                                                    abortCtrl.signal
                                                );
                                            } catch (err) {
                                                console.error('Failed to start magic continue:', err);
                                                setIsContinuing(false);
                                                magicAbortControllerRef.current = null;
                                            }
                                        }}
                                        className={cn(
                                            "group relative flex items-center gap-4 px-8 py-4 rounded-2xl font-bold transition-all duration-500 bg-white border shadow-lg hover:shadow-xl hover:-translate-y-1",
                                            isContinuing ? "border-rose-100 hover:bg-rose-50" : "border-indigo-100 hover:scale-105 active:scale-95"
                                        )}
                                    >
                                        <div className={cn(
                                            "absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity",
                                            isContinuing ? "bg-gradient-to-r from-rose-50/50 to-orange-50/50" : "bg-gradient-to-r from-indigo-50/50 to-purple-50/50"
                                        )} />
                                        <div className={cn(
                                            "relative flex items-center justify-center h-10 w-10 rounded-xl shadow-lg transition-all duration-300",
                                            isContinuing ? "bg-gradient-to-br from-rose-500 to-red-600 scale-110 shadow-rose-500/30" : "bg-gradient-to-br from-indigo-500 to-violet-600 shadow-indigo-500/30"
                                        )}>
                                            {isContinuing ? <X className="h-5 w-5 text-white" /> : <Sparkles className="h-5 w-5 text-white" />}
                                        </div>
                                        <div className="relative flex flex-col items-start translate-y-[-1px]">
                                            <span className={cn(
                                                "text-sm bg-clip-text text-transparent",
                                                isContinuing ? "bg-gradient-to-r from-rose-600 to-red-700 font-black" : "bg-gradient-to-r from-indigo-600 to-violet-700"
                                            )}>
                                                {isContinuing ? 'Stop AI Writing' : 'Magic Continue'}
                                            </span>
                                            <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap">
                                                {isContinuing ? 'Click to cancel generation' : 'Ask AI to write the next section'}
                                            </span>
                                        </div>
                                        {!isContinuing && (
                                            <div className="absolute -top-1 -right-1 flex h-3 w-3">
                                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                                                <span className="relative inline-flex rounded-full h-3 w-3 bg-indigo-500"></span>
                                            </div>
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </ResizablePanel>

                {isSidebarOpen && (
                    <>
                        <ResizableHandle withHandle />
                        <ResizablePanel defaultSize={28} minSize={20} maxSize={50} onCollapse={() => setSidebarOpen(false)}>
                            <AISidebar isOpen={isSidebarOpen} onClose={() => setSidebarOpen(false)} editor={editor} />
                        </ResizablePanel>
                    </>
                )}
            </ResizablePanelGroup>
            <EditorStatusBar editor={editor} lastSaved={lastSaved} />

            {/* ── Dialogs (mounted here so they have access to `editor`) ── */}
            {editor && (
                <>
                    <ExportDialog isOpen={isExportOpen} onClose={() => setExportOpen(false)} editor={editor} />
                    <FindReplaceDialog editor={editor} isOpen={isFindReplaceOpen} onClose={() => setFindReplaceOpen(false)} />
                </>
            )}
            <PageSetupDialog isOpen={isPageSetupOpen} onClose={() => setPageSetupOpen(false)} />
            <ShareDialog isOpen={isShareOpen} onClose={() => setShareOpen(false)} />
            <VersionHistoryDialog isOpen={isVersionHistoryOpen} onClose={() => setVersionHistoryOpen(false)} />
            <KeyboardShortcutsDialog open={isKbShortcutsOpen} onOpenChange={setKbShortcutsOpen} />
            {/* Command Palette — rendered at root so Ctrl+K works globally */}
            <CommandPalette editor={editor} />
        </div>
    );
}
