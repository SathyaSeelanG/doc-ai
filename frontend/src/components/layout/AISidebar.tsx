import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { X, Send, Sparkles, Loader2, Bot, Zap, Image as ImageIcon, Search, BarChart, ShieldCheck } from 'lucide-react';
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
    const [reviewMode, setReviewMode] = useState(true);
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
    const handleApplyRef = useRef<(instruction: string) => void>(() => { });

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
    const handleApplyWithInstruction = async (overrideInstruction?: string, isFixAttempt = false) => {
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
                    const savedPageAttrs: Array<{ header: string; footer: string; contentAlign: string }> = [];
                    editor.state.doc.forEach((node) => {
                        if (node.type.name === 'page') {
                            savedPageAttrs.push({ header: node.attrs.header || '', footer: node.attrs.footer || '', contentAlign: node.attrs.contentAlign || 'start' });
                        }
                    });

                    useDocumentStore.getState().pushUndo(editor.getJSON());

                    if (reviewMode) {
                        if (insertMode === 'replace') {
                            const originalHtml = editor.getHTML();
                            const reviewId = crypto.randomUUID();
                            const wrappedHtml = response.html.replace(/<div class="page"/g, `<div class="page" data-review-id="${reviewId}" data-original-text="${encodeURIComponent(originalHtml)}"`);
                            editor.commands.setContent(wrappedHtml);
                        } else {
                            const reviewId = crypto.randomUUID();
                            const reviewedChunks = newPageChunks.map(chunk =>
                                chunk.replace(/class="page"/, `class="page ai-review-highlight" data-review-id="${reviewId}"`)
                            );
                            let finalChunks: string[];
                            if (insertMode === 'prepend') {
                                finalChunks = [...reviewedChunks, ...splitIntoPages(editor.getHTML()).map(toPageDiv)];
                            } else if (insertMode === 'append') {
                                finalChunks = [...splitIntoPages(editor.getHTML()).map(toPageDiv), ...reviewedChunks];
                            } else {
                                finalChunks = reviewedChunks;
                            }
                            editor.commands.setContent(`<div>${finalChunks.join('')}</div>`);
                        }
                    } else {
                        let finalChunks: string[];
                        if (insertMode === 'prepend') {
                            finalChunks = [...newPageChunks, ...splitIntoPages(editor.getHTML()).map(toPageDiv)];
                        } else if (insertMode === 'append') {
                            finalChunks = [...splitIntoPages(editor.getHTML()).map(toPageDiv), ...newPageChunks];
                        } else if (insertMode === 'insert_at_page') {
                            const existing = splitIntoPages(editor.getHTML()).map(toPageDiv);
                            const idx = response.target_page_index ?? 0;
                            finalChunks = [...existing.slice(0, idx), ...newPageChunks, ...existing.slice(idx)];
                        } else {
                            finalChunks = newPageChunks;
                        }
                        editor.commands.setContent(`<div>${finalChunks.join('')}</div>`);
                    }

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

                    // ── AI Review logic (Agentic Loop) ───────────────────────────────
                    if (reviewMode && !activeTab.includes('chat') && !isFixAttempt) {
                        try {
                            const review = await apiClient.reviewEdit(currentHtml, editor.getHTML(), finalInstruction);
                            const reviewMsg = `🛡️ **AI Sentinel Audit:** ${review.status.toUpperCase()} (Score: ${Math.round(review.score * 100)}%)\n\n${review.feedback}`;

                            addChatMessage({
                                id: (Date.now() + 2).toString(),
                                role: 'assistant',
                                content: reviewMsg,
                                timestamp: Date.now(),
                                actionType: 'answer'
                            });

                            if (review.status === 'fail' && review.improvement_suggestions) {
                                toast.warning("Quality check failed. Commencing autonomous self-correction...", { duration: 5000 });
                                // ── AUTO-FIX TRIGGER ──
                                const fixInstruction = `AUTOCORRECT_REQUIRED: The previous edit failed review. \n\nREVIEWER FEEDBACK: ${review.feedback}\n\nFIX INSTRUCTIONS: ${review.improvement_suggestions}\n\nORIGINAL INSTRUCTION: ${finalInstruction}`;

                                // Recurse once with a fix flag to avoid loops
                                await handleApplyWithInstruction(`(SELF-CORRECTION) ${fixInstruction}`, true);
                                return; // Stop the current execution
                            }
                        } catch (revError) {
                            console.warn("AI Review failed to run:", revError);
                        }
                    }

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
                        <div className="relative bg-gradient-to-br from-indigo-500 to-violet-600 p-1 rounded-md shadow-lg shadow-indigo-500/20 group-hover:scale-110 transition-transform">
                            <Sparkles className="h-3 w-3 text-white" />
                            <div className="absolute inset-0 bg-white/20 rounded-md animate-pulse pointer-events-none" />
                        </div>
                        <span className="text-[11px] font-bold bg-clip-text text-transparent bg-gradient-to-r from-slate-900 via-indigo-600 to-slate-900 tracking-tight">AI Co-Pilot</span>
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
                    <div className="flex items-center gap-1">
                        <button
                            onClick={() => {
                                setReviewMode(!reviewMode);
                                toast(reviewMode ? "AI Review Sentinel Disabled" : "AI Review Sentinel Enabled", {
                                    icon: <ShieldCheck className={cn("h-4 w-4", reviewMode ? "text-slate-400" : "text-indigo-600")} />,
                                });
                            }}
                            className={cn(
                                "h-6 w-6 rounded-full flex items-center justify-center transition-all",
                                reviewMode ? "bg-indigo-50 text-indigo-600" : "text-slate-400 hover:bg-slate-100"
                            )}
                            title={reviewMode ? "AI Reviewer: Enabled" : "AI Reviewer: Disabled"}
                        >
                            <ShieldCheck className="h-3 w-3" />
                        </button>
                        <Button variant="ghost" size="icon" onClick={onClose} className="h-6 w-6 rounded-full hover:bg-rose-50 hover:text-rose-500">
                            <X className="h-3 w-3" />
                        </Button>
                    </div>
                </div>
                <div className="relative p-1 bg-slate-100/80 backdrop-blur-sm rounded-xl border border-slate-200/50 flex overflow-hidden">
                    {/* Sliding Indicator */}
                    <div
                        className={cn(
                            "absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-lg transition-all duration-300 ease-out z-0 shadow-sm",
                            activeTab === 'write'
                                ? "left-1 bg-gradient-to-br from-indigo-500 to-indigo-600"
                                : "left-[calc(50%+2px)] bg-gradient-to-br from-emerald-500 to-emerald-600"
                        )}
                    />
                    {(['write', 'chat'] as const).map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={cn(
                                "relative flex-1 flex items-center justify-center gap-2 py-2 text-[10px] font-bold uppercase tracking-wider rounded-md transition-colors duration-200 z-10",
                                activeTab === tab
                                    ? "text-white"
                                    : "text-slate-500 hover:text-slate-700"
                            )}
                        >
                            {tab === 'write' ? <><Sparkles className={cn("h-3 w-3", activeTab === 'write' ? "text-white" : "text-indigo-500")} /> Write</> : <><Bot className={cn("h-3 w-3", activeTab === 'chat' ? "text-white" : "text-emerald-500")} /> Chat</>}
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
                onSuggestionClick={(prompt) => handleApplyWithInstruction(prompt)}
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
                <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                        <div className={cn("flex items-center gap-1.5 px-2 py-1 rounded-full cursor-pointer transition-all border",
                            reviewMode ? "bg-indigo-50 border-indigo-100 text-indigo-700" : "bg-slate-50 border-slate-200 text-slate-400")}
                            onClick={() => setReviewMode(!reviewMode)}
                        >
                            <ShieldCheck className={cn("h-3 w-3", reviewMode ? "text-indigo-600" : "text-slate-400")} />
                            <span className="text-[9px] font-black uppercase tracking-widest">{reviewMode ? 'Review Mode ON' : 'Direct Edit'}</span>
                        </div>
                    </div>
                </div>
                <div className="relative group/input">
                    <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/20 to-purple-500/20 rounded-xl blur-xl opacity-0 group-focus-within/input:opacity-100 transition duration-1000" />
                    <Textarea
                        ref={textareaRef}
                        placeholder={activeTab === 'chat' ? "Ask a question about this document..." : "Describe what to do… (Enter to send)"}
                        value={instruction}
                        onChange={(e) => setInstruction(e.target.value)}
                        className="relative min-h-[68px] max-h-[140px] resize-none focus-visible:ring-indigo-200 focus-visible:ring-1 focus-visible:ring-offset-0 rounded-xl border-slate-200/60 bg-white/70 backdrop-blur-md shadow-2xl shadow-slate-200/50 font-medium text-[12px] leading-relaxed px-3 pt-2.5 pb-9 placeholder:text-slate-400 placeholder:text-[10px] transition-all"
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleApply(); } }}
                    />
                    <div className="absolute bottom-2 left-2 right-2 flex items-center gap-1.5 z-10">
                        {activeTab === 'write' && (
                            <button
                                type="button"
                                className={cn("h-7 w-7 rounded-lg flex items-center justify-center transition-all shrink-0 shadow-sm",
                                    showQuickActions ? "text-white bg-indigo-500 scale-110" : "text-slate-400 bg-white border border-slate-100 hover:text-indigo-600 hover:border-indigo-100")}
                                onClick={() => setShowQuickActions(p => !p)}
                                title="Quick actions"
                            >
                                <Zap className={cn("h-3.5 w-3.5", showQuickActions && "animate-pulse")} />
                            </button>
                        )}
                        <ModelSelector selectedModel={selectedModel} onSelect={setSelectedModel} activeTab={activeTab} />
                        <button
                            type="button"
                            disabled={isLoading || !instruction.trim()}
                            onClick={handleApply}
                            className="h-7 w-7 rounded-lg flex items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700/50 hover:from-black hover:to-slate-900 text-white transition-all disabled:opacity-40 disabled:scale-95 active:scale-90 shadow-lg shadow-black/10 shrink-0 ml-auto"
                            title="Send (Enter)"
                        >
                            {isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
