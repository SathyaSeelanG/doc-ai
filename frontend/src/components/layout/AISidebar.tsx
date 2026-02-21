import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { X, Send, Sparkles, Loader2, Bot, Zap, Image as ImageIcon, Search, BarChart } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { useDocumentStore } from '@/stores/documentStore';
import { useChatStore } from '@/stores/chatStore';
import { useEditorStore } from '@/stores/editorStore';
import { usePlannerStore } from '@/stores/plannerStore';
import { Editor } from '@tiptap/react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { executePageOperation } from '@/lib/pageManager';
import { ChatMessageList } from './ChatMessageList';
import { QuickActionsBar } from './QuickActionsBar';
import { ModelSelector } from './ModelSelector';
import { SlashCommandPopover, type SidebarCommand } from './SlashCommandPopover';

interface AISidebarProps {
    isOpen: boolean;
    onClose: () => void;
    editor: Editor | null;
}

export function AISidebar({ isOpen, onClose, editor }: AISidebarProps) {
    const [instruction, setInstruction] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [showQuickActions, setShowQuickActions] = useState(false);
    const [activeTab, setActiveTab] = useState<'write' | 'chat'>('write');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [suggestionQuery, setSuggestionQuery] = useState('');
    const [suggestionIndex, setSuggestionIndex] = useState(0);
    const [selectedText, setSelectedText] = useState('');

    const { documentId, ragStatus } = useDocumentStore();
    const { chatMessages, addChatMessage, loadChatHistory, hasOlderMessages, loadOlderMessages } = useChatStore();
    const { currentPage, totalPages, pendingSidebarInstruction, setPendingSidebarInstruction, selectedModel, setSelectedModel } = useEditorStore();
    const { pendingInstruction, setPendingInstruction, incrementLastStepCompleted } = usePlannerStore();

    const scrollRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);
    const handleApplyRef = useRef<(instruction: string) => void>(() => {});

    const SIDEBAR_COMMANDS: SidebarCommand[] = useMemo(() => [
        { id: 'write', title: '/write', description: 'Write or expand content', icon: Sparkles, text: '/write ' },
        { id: 'visuals', title: '/visuals', description: 'Generate visuals', icon: ImageIcon, text: '/visuals ' },
        { id: 'format', title: '/format', description: 'Apply formatting', icon: Zap, text: '/format ' },
        { id: 'research', title: '/research', description: 'Research and citations', icon: Search, text: '/research ' },
        { id: 'insights', title: '/insights', description: 'Document analysis', icon: BarChart, text: '/insights ' },
    ], []);

    const currentSuggestions = useMemo(() => {
        if (!suggestionQuery) return SIDEBAR_COMMANDS;
        return SIDEBAR_COMMANDS.filter(c => c.title.toLowerCase().includes(suggestionQuery.toLowerCase()));
    }, [suggestionQuery, SIDEBAR_COMMANDS]);

    // ── Effects ───────────────────────────────────────────────────────────────
    useEffect(() => {
        if (!editor) return;
        const update = () => {
            const { from, to, empty } = editor.state.selection;
            setSelectedText(empty ? '' : editor.state.doc.textBetween(from, to, ' '));
        };
        editor.on('selectionUpdate', update);
        return () => { editor.off('selectionUpdate', update); };
    }, [editor]);

    useEffect(() => {
        const last = instruction.split(/\s+/).pop() || '';
        if (last.startsWith('/')) { setShowSuggestions(true); setSuggestionQuery(last.slice(1)); }
        else setShowSuggestions(false);
    }, [instruction]);

    useEffect(() => {
        if (documentId) loadChatHistory(documentId);
    }, [documentId, loadChatHistory]);

    useEffect(() => {
        if (!pendingSidebarInstruction) return;
        setInstruction(pendingSidebarInstruction);
        textareaRef.current?.focus();
        setPendingSidebarInstruction(null);
    }, [pendingSidebarInstruction, setPendingSidebarInstruction]);

    useEffect(() => {
        if (!pendingInstruction) return;
        setPendingInstruction(null);
        handleApplyRef.current(pendingInstruction);
    }, [pendingInstruction, setPendingInstruction]);

    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [chatMessages, isOpen, isLoading]);

    useEffect(() => {
        if (isLoading) {
            setElapsedSeconds(0);
            elapsedTimerRef.current = setInterval(() => setElapsedSeconds(prev => prev + 1), 1000);
        } else {
            if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
            setElapsedSeconds(0);
        }
        return () => { if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current); };
    }, [isLoading]);

    // ── Page HTML helpers ─────────────────────────────────────────────────────
    const PAGE_BREAK_PATTERN = /<hr[^>]*class=["']page-break["'][^>]*\/?>/gi;

    const splitIntoPages = (htmlStr: string): string[] => {
        if (htmlStr.includes('data-type="page"') || htmlStr.includes("data-type='page'")) {
            const tmp = document.createElement('div');
            tmp.innerHTML = htmlStr;
            const pageDivs = Array.from(tmp.querySelectorAll('div[data-type="page"], div.page'));
            if (pageDivs.length > 0) return pageDivs.map(d => d.outerHTML);
        }
        return htmlStr.split(PAGE_BREAK_PATTERN).map(p => p.trim()).filter(p => p.length > 0);
    };

    const toPageDiv = (content: string) =>
        content.startsWith('<div') && content.includes('data-type="page"')
            ? content
            : `<div class="page" data-type="page">${content}</div>`;

    // ── Main apply handler ────────────────────────────────────────────────────
    const handleApplyWithInstruction = async (overrideInstruction?: string) => {
        const currentInstruction = overrideInstruction ?? instruction;
        if (!editor || !currentInstruction.trim() || !documentId) return;
        if (!overrideInstruction) setInstruction('');

        addChatMessage({ id: Date.now().toString(), role: 'user', content: currentInstruction, timestamp: Date.now() });
        apiClient.saveChatMessage(documentId, 'user', currentInstruction).catch(console.error);
        setIsLoading(true);

        const abortCtrl = new AbortController();
        abortControllerRef.current = abortCtrl;

        try {
            const currentHtml = editor.getHTML();
            const recentHistory = chatMessages.slice(-10).map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));
            const finalInstruction = activeTab === 'chat' ? `ANSWER_ONLY: ${currentInstruction}` : currentInstruction;

            const response = await apiClient.smartEditDocument(
                documentId, currentHtml, finalInstruction, selectedModel, recentHistory,
                { cursorPage: currentPage, totalPages, selectionText: selectedText },
                abortCtrl.signal,
            );

            if ((response as any).truncated) {
                toast.warning('Document was too long — only the first portion was analyzed. For best results, target a specific section.', { duration: 7000 });
            }

            if (response.action_type === 'page_operation' && response.page_operation) {
                executePageOperation(response.page_operation, editor, totalPages);
                const msg = response.message || 'Page operation applied.';
                toast.success(msg);
                addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: msg, timestamp: Date.now() });
                apiClient.saveChatMessage(documentId, 'assistant', msg).catch(console.error);

            } else if (response.action_type === 'answer' || response.action_type === 'clarify') {
                const text = response.answer || response.message || 'No answer returned.';
                addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: text, timestamp: Date.now() });
                apiClient.saveChatMessage(documentId, 'assistant', text).catch(console.error);

            } else if (response.action_type === 'html_update' && response.html) {
                if ((response as any).edit_failed) {
                    const failMsg = response.message || 'The AI could not process this instruction. Please rephrase.';
                    toast.error(failMsg, { duration: 5000 });
                    addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: failMsg, timestamp: Date.now() });
                    apiClient.saveChatMessage(documentId, 'assistant', failMsg).catch(console.error);
                    return;
                }

                if (response.page_settings && typeof response.page_settings === 'object') {
                    const settings = response.page_settings;
                    const setPageSettings = useDocumentStore.getState().setPageSettings;
                    const changedFields: string[] = [];
                    if (settings.margins) { setPageSettings({ margins: { ...useDocumentStore.getState().pageSettings.margins, ...settings.margins } }); changedFields.push('margins'); }
                    if (settings.headerSize) { setPageSettings({ headerSize: settings.headerSize }); changedFields.push('header size'); }
                    if (settings.footerSize) { setPageSettings({ footerSize: settings.footerSize }); changedFields.push('footer size'); }
                    if (settings.size) { setPageSettings({ size: settings.size }); changedFields.push(`size: ${settings.size.toUpperCase()}`); }
                    if (settings.orientation) { setPageSettings({ orientation: settings.orientation }); changedFields.push(`orientation: ${settings.orientation}`); }
                    if (changedFields.length > 0) toast.success(`Page settings updated — ${changedFields.join(', ')}`, { duration: 4000 });
                }

                const aiMessage = response.message || 'Document updated.';
                const isWarning = aiMessage.startsWith('⚠️') || aiMessage.toLowerCase().includes('quota');

                if (isWarning) {
                    toast.warning(aiMessage.replace('⚠️ ', '').split('.')[0], { duration: 6000 });
                    if (aiMessage.toLowerCase().includes('quota')) setSelectedModel('groq');
                    addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: aiMessage, timestamp: Date.now() });
                    apiClient.saveChatMessage(documentId, 'assistant', aiMessage).catch(console.error);
                } else {
                    const newPageChunks = splitIntoPages(response.html).map(toPageDiv);
                    const insertMode: string = response.insert_mode || (response.append_mode ? 'append' : 'replace');
                    let finalPageChunks: string[];
                    if (insertMode === 'prepend') {
                        finalPageChunks = [...newPageChunks, ...splitIntoPages(editor.getHTML()).map(toPageDiv)];
                    } else if (insertMode === 'append') {
                        finalPageChunks = [...splitIntoPages(editor.getHTML()).map(toPageDiv), ...newPageChunks];
                    } else if (insertMode === 'insert_at_page') {
                        const existing = splitIntoPages(editor.getHTML()).map(toPageDiv);
                        const idx = response.target_page_index ?? 0;
                        finalPageChunks = [...existing.slice(0, idx), ...newPageChunks, ...existing.slice(idx)];
                    } else {
                        finalPageChunks = newPageChunks;
                    }

                    const savedPageAttrs: Array<{ header: string; footer: string; contentAlign: string }> = [];
                    editor.state.doc.forEach((node) => {
                        if (node.type.name === 'page') {
                            savedPageAttrs.push({ header: node.attrs.header || '', footer: node.attrs.footer || '', contentAlign: node.attrs.contentAlign || 'start' });
                        }
                    });

                    useDocumentStore.getState().pushUndo(editor.getJSON());
                    editor.commands.setContent(`<div>${finalPageChunks.join('')}</div>`);

                    const hasNonDefaultAttrs = savedPageAttrs.some(a => a.header || a.footer || a.contentAlign !== 'start');
                    if (hasNonDefaultAttrs) {
                        const { tr, doc: newDoc } = editor.state;
                        let pi = 0;
                        newDoc.forEach((node, offset) => {
                            if (node.type.name === 'page' && pi < savedPageAttrs.length) {
                                const saved = savedPageAttrs[pi];
                                const updates: Record<string, string> = {};
                                if (saved.header && !node.attrs.header) updates.header = saved.header;
                                if (saved.footer && !node.attrs.footer) updates.footer = saved.footer;
                                if (saved.contentAlign !== 'start' && (!node.attrs.contentAlign || node.attrs.contentAlign === 'start')) updates.contentAlign = saved.contentAlign;
                                if (Object.keys(updates).length > 0) tr.setNodeMarkup(offset, undefined, { ...node.attrs, ...updates });
                                pi++;
                            }
                        });
                        if (tr.docChanged) editor.view.dispatch(tr);
                    }

                    const modeLabel = insertMode === 'prepend' ? 'Prepended' : insertMode === 'append' ? 'Added' : insertMode === 'insert_at_page' ? 'Inserted' : 'Applied';
                    toast.success(`${modeLabel}${newPageChunks.length > 1 ? ` (${newPageChunks.length} pages)` : ''}`);
                    addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: aiMessage, timestamp: Date.now(), actionType: 'html_update' });
                    apiClient.saveChatMessage(documentId, 'assistant', aiMessage).catch(console.error);
                }
            } else {
                const text = response.message || 'Done.';
                addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: text, timestamp: Date.now() });
                apiClient.saveChatMessage(documentId, 'assistant', text).catch(console.error);
            }

        } catch (error: unknown) {
            const errMsg = (error as { message?: string })?.message || '';
            if ((error as { name?: string })?.name === 'CanceledError' || abortCtrl.signal.aborted) {
                addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: 'Request cancelled.', timestamp: Date.now() });
                return;
            }
            const isQuota = errMsg.toLowerCase().includes('quota') || errMsg.toLowerCase().includes('resource_exhausted') || errMsg.includes('429');
            if (isQuota) {
                toast.error('Gemini quota exceeded — switching to Groq', { duration: 5000 });
                setSelectedModel('groq');
                const msg = "⚠️ Gemini free-tier quota exceeded. I've switched you back to ⚡ Groq Llama automatically. Please try again.";
                addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: msg, timestamp: Date.now() });
                apiClient.saveChatMessage(documentId, 'assistant', msg).catch(console.error);
            } else {
                toast.error('AI request failed — please try again');
                const msg = 'Something went wrong. Please try rephrasing your request.';
                addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: msg, timestamp: Date.now() });
                apiClient.saveChatMessage(documentId, 'assistant', msg).catch(console.error);
            }
        } finally {
            setIsLoading(false);
            abortControllerRef.current = null;
            incrementLastStepCompleted();
        }
    };

    const handleApply = () => handleApplyWithInstruction();
    handleApplyRef.current = (inst: string) => handleApplyWithInstruction(inst);

    const handleSelectSuggestion = (suggestion: SidebarCommand) => {
        const words = instruction.split(/\s+/);
        words.pop();
        setInstruction([...words, suggestion.text || ''].join(' ').trimStart());
        setShowSuggestions(false);
        setSuggestionIndex(0);
        textareaRef.current?.focus();
    };

    if (!isOpen) return null;

    return (
        <div className="w-full h-full border-l sidebar-glass flex flex-col shadow-2xl z-40 transition-all animate-in slide-in-from-right duration-500 relative bg-white/5 overflow-hidden">
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[radial-gradient(#6366f1_1px,transparent_1px)] [background-size:20px_20px]" />

            {/* Header */}
            <div className="px-3 py-2 border-b bg-white/60 backdrop-blur-xl flex flex-col gap-3 z-10 shrink-0">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="bg-gradient-to-br from-indigo-500 to-violet-600 p-1 rounded-md">
                            <Sparkles className="h-3 w-3 text-white" />
                        </div>
                        <span className="text-[11px] font-bold text-slate-700 tracking-tight">AI Co-Pilot</span>
                        <div
                            className={cn('h-1.5 w-1.5 rounded-full transition-colors duration-500',
                                ragStatus?.status === 'ready' ? 'bg-emerald-500' :
                                    ragStatus?.status === 'indexing' ? 'bg-amber-400 animate-pulse' : 'bg-slate-300'
                            )}
                            title={ragStatus?.status ?? 'not indexed'}
                        />
                        <span className="text-[8px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full">
                            p.{currentPage}/{totalPages}
                        </span>
                    </div>
                    <Button variant="ghost" size="icon" onClick={onClose} className="h-6 w-6 rounded-full hover:bg-rose-50 hover:text-rose-500">
                        <X className="h-3 w-3" />
                    </Button>
                </div>
                <div className="flex p-1 bg-slate-100/50 rounded-lg border border-slate-200/50">
                    {(['write', 'chat'] as const).map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={cn(
                                "flex-1 flex items-center justify-center gap-2 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-md transition-all",
                                activeTab === tab
                                    ? tab === 'write' ? "bg-white text-indigo-600 shadow-sm ring-1 ring-black/5" : "bg-white text-emerald-600 shadow-sm ring-1 ring-black/5"
                                    : "text-slate-500 hover:bg-white/50 hover:text-slate-700"
                            )}
                        >
                            {tab === 'write' ? <><Sparkles className="h-3 w-3" /> Write</> : <><Bot className="h-3 w-3" /> Chat</>}
                        </button>
                    ))}
                </div>
            </div>

            {/* Chat messages */}
            <ChatMessageList
                messages={chatMessages}
                isLoading={isLoading}
                elapsedSeconds={elapsedSeconds}
                selectedModel={selectedModel}
                abortControllerRef={abortControllerRef}
                editor={editor}
                hasOlderMessages={hasOlderMessages}
                documentId={documentId}
                onLoadOlder={() => documentId && loadOlderMessages(documentId, chatMessages.length)}
                scrollRef={scrollRef}
            />

            {/* Slash command popover */}
            {showSuggestions && (
                <SlashCommandPopover
                    suggestions={currentSuggestions}
                    selectedIndex={suggestionIndex}
                    onSelect={handleSelectSuggestion}
                    onHover={setSuggestionIndex}
                />
            )}

            {/* Input area */}
            <div className="p-3 pt-2 border-t bg-white z-20 shrink-0">
                {showQuickActions && activeTab === 'write' && (
                    <QuickActionsBar
                        isLoading={isLoading}
                        onAction={(prompt) => { handleApplyWithInstruction(prompt); setShowQuickActions(false); }}
                    />
                )}
                {selectedText && (
                    <div className="mb-2 p-2 bg-slate-50 border border-slate-100 rounded-lg flex items-center justify-between text-[9px] animate-in fade-in slide-in-from-bottom-1 duration-300">
                        <div className="flex items-center gap-2 text-slate-400 font-bold uppercase tracking-widest">
                            <div className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                            Selected Context
                        </div>
                        <span className="text-indigo-600 font-bold truncate max-w-[140px] italic">
                            "{selectedText.slice(0, 30)}{selectedText.length > 30 ? '…' : ''}"
                        </span>
                    </div>
                )}
                <div className="relative group">
                    <div className="absolute inset-0 bg-indigo-500 rounded-xl blur-2xl opacity-0 group-focus-within:opacity-5 transition duration-700" />
                    <Textarea
                        ref={textareaRef}
                        placeholder={activeTab === 'chat' ? "Ask a question about this document..." : "Describe what to do… (Enter to send)"}
                        value={instruction}
                        onChange={(e) => setInstruction(e.target.value)}
                        className="relative min-h-[68px] max-h-[140px] resize-none focus-visible:ring-indigo-500 focus-visible:ring-offset-0 rounded-xl border-white/80 bg-white/80 backdrop-blur-sm shadow-lg shadow-slate-200/50 font-medium text-[12px] leading-relaxed px-3 pt-2.5 pb-9 placeholder:text-slate-400 placeholder:text-[10px] transition-all ring-1 ring-slate-100"
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleApply(); } }}
                    />
                    <div className="absolute bottom-2 left-2 right-2 flex items-center gap-1.5">
                        {activeTab === 'write' && (
                            <button
                                type="button"
                                className={cn("h-6 w-6 rounded-lg flex items-center justify-center transition-colors shrink-0",
                                    showQuickActions ? "text-indigo-600 bg-indigo-50" : "text-slate-400 hover:text-indigo-600 hover:bg-indigo-50")}
                                onClick={() => setShowQuickActions(p => !p)}
                                title="Quick actions"
                            >
                                <Zap className="h-3.5 w-3.5" />
                            </button>
                        )}
                        <ModelSelector selectedModel={selectedModel} onSelect={setSelectedModel} activeTab={activeTab} />
                        <button
                            type="button"
                            disabled={isLoading || !instruction.trim()}
                            onClick={handleApply}
                            className="h-6 w-6 rounded-lg flex items-center justify-center bg-slate-900 hover:bg-black text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 shadow-sm shrink-0"
                            title="Send (Enter)"
                        >
                            {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
