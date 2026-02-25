import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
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

export function DocumentEditor({ content: contentProp, onUpdate: onUpdateProp }: DocumentEditorProps = {}) {
    const { documentId, documentJson, setDocumentJson } = useDocumentStore();
    const { isSidebarOpen, setSidebarOpen, totalPages, setTotalPages, selectedModel, pendingRawHtml, setPendingRawHtml } = useEditorStore();
    const [lastSaved, setLastSaved] = useState<Date | null>(null);
    const [isContinuing, setIsContinuing] = useState(false);

    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                undoRedo: {},
                document: false, // We use our own Doc/Page structure
                image: false,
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
            setLastSaved(new Date());

            const pages = editor.state.doc.childCount;
            if (pages !== totalPages) setTotalPages(pages);
        },
        editorProps: {
            attributes: {
                class: 'prose prose-slate prose-sm focus:outline-none max-w-none min-h-[800px]',
            },
        },
    });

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
        if (!editor || contentProp) return; // prop-driven mode: caller owns content
        const editorJson = JSON.stringify(editor.getJSON());
        const storeJson = JSON.stringify(documentJson);
        if (editorJson !== storeJson) {
            editor.commands.setContent(documentJson);
        }
    }, [documentJson, editor, contentProp]);

    if (!editor) return null;

    return (
        <div className="flex flex-col h-full bg-[#f8fafc] overflow-hidden">
            <ResizablePanelGroup direction="horizontal" className="flex-1">
                <ResizablePanel defaultSize={72} minSize={30}>
                    <div className="h-full overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200">
                        <div className="max-w-[850px] mx-auto py-12 px-8 min-h-full">
                            <div className="bg-white shadow-[0_0_50px_rgba(0,0,0,0.03)] border border-slate-100 rounded-sm relative min-h-[1056px] editor-page-container">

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
                                        disabled={isContinuing}
                                        onClick={async () => {
                                            if (!documentId) return;
                                            setIsContinuing(true);
                                            try {
                                                const currentHtml = editor.getHTML();
                                                const response = await apiClient.smartEditDocument(
                                                    documentId, currentHtml,
                                                    "Continue the document naturally. Add 1-2 relevant paragraphs at the end.",
                                                    selectedModel, [], { cursorPage: totalPages, totalPages, selectionText: '' }
                                                );

                                                if (response.action_type === 'html_update' && response.html) {
                                                    useDocumentStore.getState().pushUndo(editor.getJSON());

                                                    let finalHtml = response.html;
                                                    const reviewId = crypto.randomUUID();
                                                    // Wrap in a span that the Review extension recognizes
                                                    finalHtml = `<span data-review-id="${reviewId}">${finalHtml}</span>`;

                                                    if (response.insert_mode === 'append' || response.append_mode) {
                                                        editor.commands.insertContentAt(editor.state.doc.content.size - 2, finalHtml);
                                                    } else {
                                                        editor.commands.setContent(finalHtml);
                                                    }
                                                    toast.success('AI continuation added (Pending Review)');
                                                }
                                            } catch (err) {
                                                toast.error('AI failed to continue document');
                                            } finally {
                                                setIsContinuing(false);
                                            }
                                        }}
                                        className={cn(
                                            "group relative flex items-center gap-4 px-8 py-4 rounded-2xl font-bold transition-all duration-500 bg-white border border-indigo-100 shadow-lg hover:shadow-xl hover:-translate-y-1",
                                            isContinuing ? "opacity-80 pointer-events-none" : "hover:scale-105 active:scale-95"
                                        )}
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-indigo-50/50 to-purple-50/50 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity" />
                                        <div className={cn("relative flex items-center justify-center h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-indigo-500/30 shadow-lg", isContinuing && "animate-spin")}>
                                            {isContinuing ? <Loader2 className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
                                        </div>
                                        <div className="relative flex flex-col items-start translate-y-[-1px]">
                                            <span className="text-sm bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-violet-700">Magic Continue</span>
                                            <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap">Ask AI to write the next section</span>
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
        </div>
    );
}
