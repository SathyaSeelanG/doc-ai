import { useEditor, EditorContent } from '@tiptap/react';
import { BubbleMenu } from './tiptap/BubbleMenu';
import { TableBubbleMenu } from './tiptap/TableBubbleMenu';
import StarterKit from '@tiptap/starter-kit';
import { Underline } from '@tiptap/extension-underline';
import { TextAlign } from '@tiptap/extension-text-align';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { ImageResize } from '../extensions/ImageResize';
import { Placeholder } from '@tiptap/extension-placeholder';
import { Color } from '@tiptap/extension-color';
import { ColumnList, Column } from '../extensions/MultiColumn';
import BulletList from '@tiptap/extension-bullet-list';
import OrderedList from '@tiptap/extension-ordered-list';
import { Shape } from '../extensions/Shape';
import CodeBlock from '@tiptap/extension-code-block';
import { ChartExtension } from '../extensions/Chart';
import { PageBreak } from '../extensions/PageBreak';
import { Doc } from '../extensions/Doc';
import { Page } from '../extensions/Page';
import { PageNodeView } from '../extensions/PageNodeView';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { TextStyle } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import { Link } from '@tiptap/extension-link';
import CharacterCount from '@tiptap/extension-character-count';
import { FontFamily } from '@tiptap/extension-font-family';
import { Subscript } from '@tiptap/extension-subscript';
import { Superscript } from '@tiptap/extension-superscript';
import { TaskList } from '@tiptap/extension-task-list';
import { TaskItem } from '@tiptap/extension-task-item';
import { FontSize } from '../extensions/FontSize';
import { LineHeight } from '../extensions/LineHeight';
import { Signature } from '../extensions/Signature';
import { useDocumentStore } from '@/stores/documentStore';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api';
import { useEffect, useState } from 'react';
import {
    ResizableHandle,
    ResizablePanel,
    ResizablePanelGroup,
} from "@/components/ui/resizable";
import { EditorToolbar } from './EditorToolbar';
import { FindReplaceDialog } from './FindReplaceDialog';
import { AISidebar } from './AISidebar';
import { PageSetupDialog } from './PageSetupDialog';
import { SlashCommand, suggestionOptions } from '../extensions/SlashCommand';
import { Indent } from '../extensions/Indent';
import { ExportDialog } from './ExportDialog';
import { VersionHistoryDialog } from './VersionHistoryDialog';
import { ShareDialog } from './ShareDialog';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { FloatingAIToolbar } from './FloatingAIToolbar';
import { DocumentOutline } from './DocumentOutline';
import { KeyboardShortcutsDialog } from './KeyboardShortcutsDialog';
import { EditorStatusBar } from './EditorStatusBar';

// ── Custom hooks ──────────────────────────────────────────────────────────────
import { useAutoSave } from '@/hooks/useAutoSave';
import { usePagination } from '@/hooks/usePagination';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useAIEdits } from '@/hooks/useAIEdits';
import { useFontLoader } from '@/hooks/useFontLoader';

export function DocumentEditor() {
    const {
        documentJson,
        setDocumentJson,
        saveToBackend,
        setStats,
        documentId,
        pageSettings,
        isSaving,
    } = useDocumentStore();

    const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
    const [isAISidebarOpen,   setIsAISidebarOpen]   = useState(false);
    const [isPageSetupOpen,   setIsPageSetupOpen]   = useState(false);
    const [isExportOpen,      setIsExportOpen]      = useState(false);
    const [isHistoryOpen,     setIsHistoryOpen]     = useState(false);
    const [isShareOpen,       setIsShareOpen]       = useState(false);
    const [isFocusMode,       setIsFocusMode]       = useState(false);
    const [isOutlineOpen,     setIsOutlineOpen]     = useState(false);
    const [isShortcutsOpen,   setIsShortcutsOpen]   = useState(false);

    // ── Custom event bus (toolbar buttons → dialogs) ──────────────────────────
    useEffect(() => {
        const handleOpenPageSetup = () => setIsPageSetupOpen(true);
        const handleOpenExport    = () => setIsExportOpen(true);
        const handleOpenHistory   = () => setIsHistoryOpen(true);
        const handleOpenShare     = () => setIsShareOpen(true);
        const handleToggleAI = (e?: Event) => {
            const detail = (e as CustomEvent)?.detail;
            if (detail?.instruction) setIsAISidebarOpen(true);
            else setIsAISidebarOpen(prev => !prev);
        };

        window.addEventListener('open-page-setup',   handleOpenPageSetup);
        window.addEventListener('open-export',        handleOpenExport);
        window.addEventListener('open-history',       handleOpenHistory);
        window.addEventListener('open-share',         handleOpenShare);
        window.addEventListener('toggle-ai-sidebar',  handleToggleAI);

        return () => {
            window.removeEventListener('open-page-setup',   handleOpenPageSetup);
            window.removeEventListener('open-export',        handleOpenExport);
            window.removeEventListener('open-history',       handleOpenHistory);
            window.removeEventListener('open-share',         handleOpenShare);
            window.removeEventListener('toggle-ai-sidebar',  handleToggleAI);
        };
    }, []);

    // ── Editor initialisation ─────────────────────────────────────────────────
    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                document: false,
                heading: { levels: [1, 2, 3, 4, 5, 6] },
                bulletList: false,
                orderedList: false,
                codeBlock: false,
                underline: false,
                link: false,
            }),
            Doc,
            Page.extend({
                addNodeView() { return ReactNodeViewRenderer(PageNodeView); },
            }),
            TextStyle,
            Color,
            Highlight.configure({ multicolor: true }),
            Underline,
            TextAlign.configure({ types: ['heading', 'paragraph'] }),
            BulletList.extend({
                addAttributes() {
                    return {
                        listStyleType: {
                            default: 'disc',
                            parseHTML: el => el.style.listStyleType || 'disc',
                            renderHTML: attrs => ({ style: `list-style-type: ${attrs.listStyleType}` }),
                        },
                    };
                },
            }),
            OrderedList.extend({
                addAttributes() {
                    return {
                        listStyleType: {
                            default: 'decimal',
                            parseHTML: el => el.style.listStyleType || 'decimal',
                            renderHTML: attrs => ({ style: `list-style-type: ${attrs.listStyleType}` }),
                        },
                    };
                },
            }),
            Table.configure({ resizable: true }),
            TableRow,
            TableCell.extend({
                addAttributes() {
                    return {
                        ...this.parent?.(),
                        backgroundColor: {
                            default: null,
                            parseHTML: el => el.style.backgroundColor,
                            renderHTML: attrs => attrs.backgroundColor
                                ? { style: `background-color: ${attrs.backgroundColor}` }
                                : {},
                        },
                        verticalAlign: {
                            default: null,
                            parseHTML: el => el.style.verticalAlign,
                            renderHTML: attrs => attrs.verticalAlign
                                ? { style: `vertical-align: ${attrs.verticalAlign}` }
                                : {},
                        },
                    };
                },
            }),
            TableHeader,
            ImageResize.configure({ inline: true, allowBase64: true }),
            Placeholder.configure({ placeholder: 'Start typing your document... (Try typing "/" for commands)' }),
            SlashCommand.configure({ suggestion: suggestionOptions }),
            FontFamily,
            Subscript,
            Superscript,
            TaskList,
            TaskItem.configure({ nested: true }),
            FontSize,
            LineHeight,
            Link.configure({ openOnClick: false, autolink: true }),
            ColumnList,
            Column,
            Shape,
            CodeBlock.configure({ HTMLAttributes: { class: 'rounded-md bg-muted p-4 font-mono text-sm' } }),
            ChartExtension,
            PageBreak,
            CharacterCount,
            Indent.configure({ types: ['paragraph', 'heading', 'blockquote', 'codeBlock'] }),
            Signature,
        ],
        content: documentJson,
        editorProps: {
            attributes: { class: 'prose prose-sm sm:prose lg:prose-lg xl:prose-xl focus:outline-none max-w-none' },
        },
        onUpdate: ({ editor }) => {
            setDocumentJson(editor.getJSON());
            const stats = editor.storage.characterCount;
            setStats({ characters: stats.characters(), words: stats.words() });
        },
    });

    // Sync store → editor when not focused
    useEffect(() => {
        if (!editor || editor.isFocused) return;
        if (JSON.stringify(editor.getJSON()) !== JSON.stringify(documentJson)) {
            editor.commands.setContent(documentJson, { emitUpdate: false });
        }
    }, [documentJson, editor]);

    // ── Hooks ─────────────────────────────────────────────────────────────────
    useFontLoader();
    useAIEdits(editor);
    const { lastSaved } = useAutoSave({ documentId, documentJson, pageSettings, saveToBackend });
    const { currentPage, totalPages } = usePagination(editor, documentJson);
    useKeyboardShortcuts({
        onFindReplace:    () => setIsFindReplaceOpen(prev => !prev),
        onAIToggle:       () => setIsAISidebarOpen(prev => !prev),
        onFocusMode:      () => setIsFocusMode(prev => !prev),
        onOutlineToggle:  () => setIsOutlineOpen(prev => !prev),
        onShortcutsHelp:  () => setIsShortcutsOpen(true),
    });

    // ── Helpers ───────────────────────────────────────────────────────────────
    const getSaveLabel = () => {
        if (isSaving) return 'Saving...';
        if (!documentId) return 'Not saved';
        if (!lastSaved) return 'Changes auto-saved';
        const secsAgo = Math.floor((Date.now() - lastSaved.getTime()) / 1000);
        if (secsAgo < 60) return 'Saved just now';
        const minsAgo = Math.floor(secsAgo / 60);
        return `Saved ${minsAgo} min${minsAgo !== 1 ? 's' : ''} ago`;
    };

    if (!editor) {
        return <div className="flex items-center justify-center h-full">Loading editor...</div>;
    }

    return (
        <div className="flex flex-col h-full relative">
            {/* Toolbar — hidden in focus mode */}
            {!isFocusMode && (
                <EditorToolbar
                    editor={editor}
                    onFindToggle={() => setIsFindReplaceOpen(prev => !prev)}
                    onAIToggle={() => setIsAISidebarOpen(prev => !prev)}
                    onPageSetup={() => setIsPageSetupOpen(true)}
                    onExport={() => setIsExportOpen(true)}
                    onShare={() => setIsShareOpen(true)}
                    onHistory={() => setIsHistoryOpen(true)}
                />
            )}

            {/* Focus mode exit button — appears on hover */}
            {isFocusMode && (
                <div className="absolute top-3 right-4 z-50 opacity-0 hover:opacity-100 transition-opacity duration-200">
                    <Button variant="outline" size="sm" className="text-xs shadow-sm"
                        onClick={() => setIsFocusMode(false)}>
                        Exit Focus Mode
                    </Button>
                </div>
            )}

            {/* Dialogs */}
            <ExportDialog         isOpen={isExportOpen}      onClose={() => setIsExportOpen(false)}      editor={editor} />
            <VersionHistoryDialog isOpen={isHistoryOpen}     onClose={() => setIsHistoryOpen(false)} />
            <ShareDialog          isOpen={isShareOpen}       onClose={() => setIsShareOpen(false)} />
            <PageSetupDialog      isOpen={isPageSetupOpen}   onClose={() => setIsPageSetupOpen(false)} />
            <FindReplaceDialog       editor={editor} isOpen={isFindReplaceOpen} onClose={() => setIsFindReplaceOpen(false)} />
            <KeyboardShortcutsDialog open={isShortcutsOpen} onOpenChange={setIsShortcutsOpen} />

            {/* Main resizable layout */}
            <ResizablePanelGroup direction="horizontal" className="flex-1 overflow-hidden relative">
                {/* Outline panel */}
                {isOutlineOpen && (
                    <ResizablePanel defaultSize={16} minSize={12} maxSize={24}>
                        <DocumentOutline editor={editor} className="h-full" />
                    </ResizablePanel>
                )}
                {isOutlineOpen && <ResizableHandle />}

                <ResizablePanel defaultSize={isAISidebarOpen ? 72 : 100} minSize={50}>
                    <div className={cn(
                        "h-full flex flex-col overflow-auto relative page-container bg-pattern",
                        isFocusMode
                            ? "bg-white dark:bg-gray-950"
                            : "bg-gray-100 dark:bg-gray-900"
                    )}>
                        <div className="flex-1 relative flex flex-col items-center pt-8 pb-8 min-h-screen">
                            <div className="relative">
                                {/* Selection bubble menu */}
                                <BubbleMenu
                                    editor={editor}
                                    tippyOptions={{ duration: 100 }}
                                    className="flex items-center bg-white border border-slate-200 rounded-lg shadow-xl p-1 gap-0.5 animate-in fade-in zoom-in-95 duration-200 z-[100]"
                                >
                                    <Button variant="ghost" size="sm"
                                        onClick={() => editor.chain().focus().toggleBold().run()}
                                        className={cn("h-7 w-7 p-0 font-bold text-xs hover:bg-slate-50",
                                            editor.isActive('bold') && "bg-slate-100 text-indigo-600")}>
                                        B
                                    </Button>
                                    <Button variant="ghost" size="sm"
                                        onClick={() => editor.chain().focus().toggleItalic().run()}
                                        className={cn("h-7 w-7 p-0 italic text-xs hover:bg-slate-50",
                                            editor.isActive('italic') && "bg-slate-100 text-indigo-600")}>
                                        I
                                    </Button>
                                    <Button variant="ghost" size="sm"
                                        onClick={() => editor.chain().focus().toggleUnderline().run()}
                                        className={cn("h-7 w-7 p-0 underline text-xs hover:bg-slate-50",
                                            editor.isActive('underline') && "bg-slate-100 text-indigo-600")}>
                                        U
                                    </Button>
                                    <div className="w-px h-4 bg-slate-200 mx-1" />
                                    <Button variant="ghost" size="sm"
                                        onClick={() => setIsAISidebarOpen(true)}
                                        className="h-7 px-2 text-[9px] font-black uppercase tracking-widest text-indigo-600 hover:bg-slate-50 flex items-center gap-1.5">
                                        <Sparkles className="h-3 w-3" />
                                        Ask AI
                                    </Button>
                                </BubbleMenu>

                                <FloatingAIToolbar editor={editor} />
                                <TableBubbleMenu editor={editor} />
                                <EditorContent editor={editor} />
                            </div>
                        </div>
                    </div>
                </ResizablePanel>

                {isAISidebarOpen && (
                    <>
                        <ResizableHandle withHandle />
                        <ResizablePanel
                            defaultSize={28}
                            minSize={20}
                            maxSize={50}
                            onCollapse={() => setIsAISidebarOpen(false)}
                        >
                            <AISidebar
                                isOpen={isAISidebarOpen}
                                onClose={() => setIsAISidebarOpen(false)}
                                editor={editor}
                            />
                        </ResizablePanel>
                    </>
                )}
            </ResizablePanelGroup>

            {/* Status Bar */}
            <EditorStatusBar editor={editor} lastSaved={lastSaved} />
            <div className="px-3 py-1 border-t text-[10px] text-muted-foreground bg-muted/20 flex justify-between items-center print:hidden">
                <span className="font-medium">Page {currentPage} of {totalPages}</span>
                <div className="flex gap-2 items-center">
                    <Button
                        variant="outline"
                        size="sm"
                        className="h-6 text-[10px] border-purple-200 hover:bg-purple-50 hover:text-purple-700"
                        onClick={async () => {
                            if (!editor || !documentId) return;
                            toast.promise(async () => {
                                const response = await apiClient.editDocument(
                                    documentId,
                                    editor.getHTML(),
                                    "Polish this entire document for professional tone, better flow, clarity, and correct any grammar/spelling issues while preserving the overall structure."
                                );
                                if (response.html) editor.commands.setContent(response.html);
                            }, {
                                loading: 'AI is polishing your document...',
                                success: 'Document polished!',
                                error: 'Failed to polish document',
                            });
                        }}
                    >
                        <Sparkles className="w-3 h-3 mr-1" /> AI Polish
                    </Button>
                </div>
            </div>
        </div>
    );
}
