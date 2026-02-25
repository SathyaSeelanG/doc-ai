import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { X, Send, Sparkles, Loader2, Bot, Zap, Image as ImageIcon, Search, BarChart, ShieldCheck, Cpu, Workflow, Clock, Undo2, Check, Lock } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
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
    const [activeTab, setActiveTab] = useState<'write' | 'chat' | 'activity' | 'metrics'>('write');
    const [reviewMode, setReviewMode] = useState(true);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [suggestionQuery, setSuggestionQuery] = useState('');
    const [suggestionIndex, setSuggestionIndex] = useState(0);
    const [selectedText, setSelectedText] = useState('');

    const { documentId, ragStatus, lastAnalysis, setLastAnalysis, comparisonMode, startComparison, stopComparison,
        versions, loadVersions, createVersion
    } = useDocumentStore();
    const { chatMessages, addChatMessage, updateMessage, loadChatHistory, hasOlderMessages, loadOlderMessages } = useChatStore();
    const { currentPage, totalPages, pendingSidebarInstruction, setPendingSidebarInstruction, selectedModel, setSelectedModel } = useEditorStore();
    const { pendingInstruction, setPendingInstruction, incrementLastStepCompleted } = usePlannerStore();

    const scrollRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);
    const handleApplyRef = useRef<(instruction: string) => void>(() => { });

    const [persistedAuditLog, setPersistedAuditLog] = useState<any[]>([]);

    useEffect(() => {
        if (activeTab === 'activity' && documentId) {
            apiClient.getAuditLog(documentId).then(setPersistedAuditLog).catch(console.error);
            loadVersions();
        }
    }, [activeTab, documentId, loadVersions]);

    const combinedAuditLog = useMemo(() => {
        const sessionLog = useDocumentStore.getState().auditLog;
        const merged: any[] = [...sessionLog].map(s => ({ ...s, isSession: true, success: true }));

        persistedAuditLog.forEach(p => {
            if (!merged.find(s => s.id === p.id)) {
                merged.push({
                    id: p.id,
                    command: p.command,
                    result: p.action_taken,
                    timestamp: new Date(p.timestamp).getTime(),
                    snapshotBefore: undefined,
                    isSession: false,
                    changes_applied: p.changes_applied,
                    success: p.success ?? true
                });
            }
        });

        versions.forEach(v => {
            merged.push({
                id: `v-${v.version_number}`,
                isVersion: true,
                version_number: v.version_number,
                command: `Cloud Snapshot #${v.version_number}`,
                result: 'Checkpoint Saved',
                timestamp: new Date(v.created_at).getTime(),
                isSession: false,
                success: true
            });
        });

        return merged.sort((a, b) => b.timestamp - a.timestamp);
    }, [persistedAuditLog, useDocumentStore.getState().auditLog, versions]);

    const SIDEBAR_COMMANDS: SidebarCommand[] = useMemo(() => [
        { id: 'write', title: '/write', description: 'Write or expand content', icon: Sparkles, text: '/write ' },
        { id: 'visuals', title: '/visuals', description: 'Generate visuals', icon: ImageIcon, text: '/visuals ' },
        { id: 'format', title: '/format', description: 'Apply formatting', icon: Zap, text: '/format ' },
        { id: 'research', title: '/research', description: 'Research and citations', icon: Search, text: '/research ' },
        { id: 'insights', title: '/insights', description: 'Document analysis & scores', icon: BarChart, text: '/insights ' },
        { id: 'plan', title: '/plan', description: 'Create a multi-step execution plan', icon: Zap, text: '/plan ' },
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

            // ── Insights Detection ──
            if (currentInstruction.startsWith('/insights')) {
                setIsLoading(true);
                try {
                    const response = await apiClient.analyzeDocument({
                        doc_id: documentId,
                        html: currentHtml,
                        instruction: currentInstruction.replace('/insights', '').trim() || "Provide a comprehensive analysis of this document."
                    });

                    const msg = response.explanation || "Analysis complete.";
                    useDocumentStore.getState().setLastAnalysis(response.analysis);

                    addChatMessage({
                        id: Date.now().toString(),
                        role: 'assistant',
                        content: msg,
                        timestamp: Date.now(),
                        actionType: 'analysis',
                        analysisData: response.analysis
                    });
                    apiClient.saveChatMessage(documentId, 'assistant', msg).catch(console.error);
                } catch (err) {
                    toast.error("Analysis failed. Insights unavailable.");
                } finally {
                    setIsLoading(false);
                }
                return;
            }

            // ── Planner Detection ──
            if (currentInstruction.startsWith('/plan ')) {
                const goal = currentInstruction.replace('/plan ', '').trim();
                const { startPlanning, stopPlanning, setPlan } = usePlannerStore.getState();

                setIsLoading(true);
                startPlanning();
                try {
                    const response = await apiClient.createPlan(documentId, goal, currentHtml, selectedModel);
                    setPlan(response.goal, response.steps.map((s: any) => ({ ...s, status: 'pending' })));
                    toast.success("Strategy generated! Review Mission Control.");
                } catch (err) {
                    toast.error("Planning failed. Strategy room unavailable.");
                } finally {
                    stopPlanning();
                    setIsLoading(false);
                }
                return;
            }

            // ── CHAT MODE (Streaming) ──
            if (activeTab === 'chat') {
                let fullAnswer = '';
                const tempId = (Date.now() + 1).toString();

                // Add an empty assistant message to be filled
                addChatMessage({ id: tempId, role: 'assistant', content: '', timestamp: Date.now() });

                await apiClient.streamRagChat(
                    documentId,
                    currentInstruction,
                    (token) => {
                        fullAnswer += token;
                        updateMessage(tempId, fullAnswer);
                    },
                    (sources) => {
                        console.log('RAG Sources:', sources);
                    },
                    async () => {
                        setIsLoading(false);
                        apiClient.saveChatMessage(documentId, 'assistant', fullAnswer).catch(console.error);
                    },
                    (err) => {
                        console.error('Chat Stream error:', err);
                        setIsLoading(false);
                        toast.error('Chat interrupted');
                    },
                    abortCtrl.signal
                );
                return;
            }

            // ── WRITE MODE (Standard Smart Edit Path) ──
            const response = await apiClient.smartEditDocument(
                documentId, currentHtml, currentInstruction, selectedModel, recentHistory,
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

                    const snapshotBefore = editor.getJSON();
                    const addAuditEntry = useDocumentStore.getState().addAuditEntry;

                    if (reviewMode) {
                        // Build the final HTML (same as direct-edit, no HTML attribute hacks)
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

                        // Apply TipTap Review mark to all text nodes via PM transaction
                        const reviewId = crypto.randomUUID();
                        const reviewMark = editor.schema.marks.review;
                        if (reviewMark) {
                            const tr = editor.state.tr;
                            let applied = false;
                            editor.state.doc.descendants((node, pos) => {
                                if (node.isText) {
                                    tr.addMark(pos, pos + node.nodeSize, reviewMark.create({ id: reviewId }));
                                    applied = true;
                                }
                            });
                            if (applied) editor.view.dispatch(tr);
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

                    // Add to Audit Log
                    addAuditEntry({
                        command: currentInstruction,
                        result: response.message || 'Updated document content',
                        snapshotBefore
                    });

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

                    // Show reviewer feedback if it was corrected or audited
                    if (response.reviewer_feedback) {
                        addChatMessage({
                            id: (Date.now() + 2).toString(),
                            role: 'assistant',
                            content: `🛡️ **Sentinel Audit:** ${response.reviewer_feedback}`,
                            timestamp: Date.now(),
                        });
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

    const [selectedImage, setSelectedImage] = useState<{ data: string; mimeType: string } | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // ── Vision Support ────────────────────────────────────────────────────────
    const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        processImageFile(file);
    };

    const processImageFile = (file: File) => {
        if (!file.type.startsWith('image/')) {
            toast.error('Please upload an image file (PNG, JPG, etc)');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const result = e.target?.result as string;
            if (result) {
                setSelectedImage({
                    data: result.split(',')[1], // remove data:image/png;base64,
                    mimeType: file.type
                });
                toast.success('Image attached for analysis');
            }
        };
        reader.readAsDataURL(file);
    };

    const handleVisionAnalyze = async () => {
        if (!selectedImage || !documentId) return;

        setIsLoading(true);
        addChatMessage({
            id: Date.now().toString(),
            role: 'user',
            content: instruction || 'Analyze this screenshot.',
            timestamp: Date.now(),
            // @ts-ignore
            image: `data:${selectedImage.mimeType};base64,${selectedImage.data}`
        });

        const abortCtrl = new AbortController();
        abortControllerRef.current = abortCtrl;

        try {
            const response = await apiClient.visionAnalyze(
                documentId,
                selectedImage.data,
                instruction,
                'gemini-flash',
                selectedImage.mimeType,
                abortCtrl.signal
            );

            if (response.action_type === 'html_update' && response.html) {
                const chunks = splitIntoPages(response.html).map(toPageDiv);
                useDocumentStore.getState().pushUndo(editor?.getJSON());
                editor?.commands.setContent(`<div>${splitIntoPages(editor.getHTML()).map(toPageDiv).join('')}${chunks.join('')}</div>`);
                toast.success('Appendix section generated from image!');
            }

            const text = response.answer || response.message || 'Analysis complete.';
            addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: text, timestamp: Date.now() });
            apiClient.saveChatMessage(documentId, 'assistant', text).catch(console.error);

            setSelectedImage(null);
            setInstruction('');

        } catch (error) {
            toast.error('Vision analysis failed');
        } finally {
            setIsLoading(false);
            abortControllerRef.current = null;
        }
    };

    const handleApply = () => {
        if (selectedImage) {
            handleVisionAnalyze();
        } else {
            handleApplyWithInstruction();
        }
    };

    handleApplyRef.current = (inst: string) => handleApplyWithInstruction(inst);

    const handleSelectSuggestion = (suggestion: SidebarCommand) => {
        const words = instruction.split(/\s+/);
        words.pop();
        setInstruction([...words, suggestion.text || ''].join(' ').trimStart());
        setShowSuggestions(false);
        setSuggestionIndex(0);
        textareaRef.current?.focus();
    };

    // Drag and drop handlers
    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const file = e.dataTransfer.files?.[0];
        if (file) processImageFile(file);
    };

    if (!isOpen) return null;

    return (
        <div
            className="w-full h-full border-l sidebar-glass flex flex-col shadow-2xl z-40 transition-all animate-in slide-in-from-right duration-500 relative bg-white/5 overflow-hidden"
            onDragOver={handleDragOver}
            onDrop={handleDrop}
        >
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

                    {/* Comparison Active Controller */}
                    {comparisonMode.active && (
                        <div className="mx-2 p-2 bg-blue-600 rounded-xl flex items-center justify-between gap-4 animate-in slide-in-from-top-4 shadow-xl shadow-blue-500/20">
                            <div className="flex items-center gap-2 pl-2">
                                <div className="h-2 w-2 rounded-full bg-white animate-pulse" />
                                <span className="text-[9px] font-black uppercase tracking-widest text-white">Comparing History</span>
                            </div>
                            <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-3 bg-white/20 hover:bg-white/30 text-white text-[9px] font-black uppercase tracking-widest rounded-lg"
                                onClick={() => {
                                    const original = stopComparison();
                                    if (original && editor) {
                                        editor.commands.setContent(original);
                                        toast('Returned to current version');
                                    }
                                }}
                            >
                                <X className="h-3 w-3 mr-1" /> Exit
                            </Button>
                        </div>
                    )}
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
                            "absolute top-1 bottom-1 w-[calc(25%-4px)] rounded-lg transition-all duration-300 ease-out z-0 shadow-sm",
                            activeTab === 'write'
                                ? "left-1 bg-gradient-to-br from-indigo-500 to-indigo-600"
                                : activeTab === 'chat'
                                    ? "left-[calc(25%+2px)] bg-gradient-to-br from-emerald-500 to-emerald-600"
                                    : activeTab === 'activity'
                                        ? "left-[calc(50%+2px)] bg-gradient-to-br from-orange-500 to-orange-600"
                                        : "left-[calc(75%+2px)] bg-gradient-to-br from-fuchsia-500 to-fuchsia-600"
                        )}
                    />
                    {(['write', 'chat', 'activity', 'metrics'] as const).map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={cn(
                                "relative flex-1 flex items-center justify-center gap-2 py-2 text-[9px] font-black uppercase tracking-wider rounded-md transition-colors duration-200 z-10",
                                activeTab === tab
                                    ? "text-white"
                                    : "text-slate-500 hover:text-slate-700"
                            )}
                        >
                            {tab === 'write' ? <Sparkles className="h-3 w-3" /> :
                                tab === 'chat' ? <Bot className="h-3 w-3" /> :
                                    tab === 'activity' ? <Clock className="h-3 w-3" /> :
                                        <BarChart className="h-3 w-3" />}
                            <span className="hidden xs:inline">{tab === 'write' ? 'Write' : tab === 'chat' ? 'Chat' : tab === 'activity' ? 'History' : 'Metrics'}</span>
                        </button>
                    ))}
                </div>
            </div>

            {activeTab === 'activity' ? (
                <div className="flex-1 flex flex-col p-4 space-y-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Neural Audit Trail</span>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={createVersion}
                                className="h-6 px-2 text-[8px] font-black uppercase tracking-widest text-amber-600 border-amber-100 bg-amber-50 hover:bg-amber-100"
                            >
                                <Lock className="w-2.5 h-2.5 mr-1" /> Snapshot
                            </Button>
                            <Badge variant="outline" className="text-[10px] font-bold text-indigo-600 border-indigo-100 bg-indigo-50 px-1.5 h-5 flex items-center gap-1">
                                <Workflow className="w-2.5 h-2.5" /> Persistent
                            </Badge>
                        </div>
                    </div>
                    <ScrollArea className="flex-1 -mx-2 px-2">
                        <div className="space-y-4">
                            {combinedAuditLog.length === 0 ? (
                                <div className="py-24 text-center space-y-4 opacity-40">
                                    <Clock className="h-12 w-12 text-slate-300 mx-auto" />
                                    <p className="text-[10px] font-black uppercase tracking-widest leading-loose">No neural activities recorded<br />in recent cycles</p>
                                </div>
                            ) : (
                                combinedAuditLog.map((entry: any) => (
                                    <div key={entry.id} className="p-4 rounded-[1.5rem] bg-white border border-slate-100 shadow-sm space-y-3 group/entry hover:border-indigo-200 hover:shadow-md transition-all">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <Badge variant="secondary" className={cn(
                                                    "text-[8px] font-black border-none uppercase tracking-tighter px-1.5 h-4.5",
                                                    entry.isVersion ? "bg-amber-100 text-amber-700" : entry.isSession ? "bg-indigo-100 text-indigo-700" : "bg-slate-100 text-slate-600"
                                                )}>
                                                    {entry.isVersion ? `Snapshot v${entry.version_number}` : entry.isSession ? 'Session' : 'Sync'}
                                                </Badge>
                                                {entry.success === false && <Badge variant="destructive" className="text-[8px] px-1 h-3.5">Error</Badge>}
                                            </div>
                                            <span className="text-[9px] font-bold text-slate-400">{new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                        </div>

                                        <div className="space-y-1">
                                            <p className="text-[11px] font-black text-slate-800 leading-relaxed italic">"{entry.command}"</p>
                                            <div className="text-[9px] font-bold text-indigo-500 uppercase tracking-widest flex items-center gap-1">
                                                <Zap className="w-2.5 h-2.5" /> {String(entry.result || '').replace('_', ' ')}
                                            </div>
                                        </div>

                                        {(entry.changes_applied && Object.keys(entry.changes_applied).length > 0) && (
                                            <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                                                <div className="text-[8px] font-black uppercase tracking-widest text-slate-400">Impact Summary</div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {Object.entries(entry.changes_applied).map(([k, v]) => (
                                                        <span key={k} className="text-[9px] font-medium text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-100">
                                                            {k.replace('_', ' ')}: <span className="font-bold text-indigo-600">{v === true ? 'YES' : v === false ? 'NO' : String(v)}</span>
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        <div className="flex items-center gap-2 pt-1">
                                            {entry.isSession && entry.snapshotBefore && (
                                                <>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => {
                                                            if (editor) {
                                                                useDocumentStore.getState().pushUndo(editor.getJSON());
                                                                editor.commands.setContent(entry.snapshotBefore);
                                                                toast.success('Rolled back to previous state');
                                                            }
                                                        }}
                                                        className="h-8 flex-1 text-[9px] font-black uppercase tracking-widest text-orange-600 hover:text-orange-700 hover:bg-orange-50 rounded-xl"
                                                    >
                                                        <Undo2 className="w-3 h-3 mr-1" /> Rollback
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => {
                                                            if (!editor) return;
                                                            const current = editor.getJSON();
                                                            startComparison(entry.id, entry.snapshotBefore, current);
                                                            editor.commands.setContent(entry.snapshotBefore);
                                                            toast.info('Historical Comparison Mode Active');
                                                        }}
                                                        className={cn(
                                                            "h-8 flex-1 text-[9px] font-black uppercase tracking-widest rounded-xl transition-all",
                                                            comparisonMode.active && comparisonMode.comparingToId === entry.id
                                                                ? "bg-blue-600 text-white hover:bg-blue-700 shadow-lg shadow-blue-500/20"
                                                                : "text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                                        )}
                                                    >
                                                        <Search className="w-3 h-3 mr-1" /> Compare
                                                    </Button>
                                                </>
                                            )}
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => {
                                                    setInstruction(entry.command);
                                                    handleApplyWithInstruction(entry.command);
                                                }}
                                                className="h-8 flex-1 text-[9px] font-black uppercase tracking-widest text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-xl"
                                            >
                                                <Sparkles className="w-3 h-3 mr-1" /> Re-run
                                            </Button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </ScrollArea>
                </div>
            ) : activeTab === 'metrics' ? (
                <div className="flex-1 flex flex-col p-4 space-y-6 overflow-hidden">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Document Intelligence</span>
                        <Badge variant="outline" className="text-[10px] font-bold text-fuchsia-600 border-fuchsia-100 bg-fuchsia-50 px-1.5 h-5 flex items-center gap-1">
                            <BarChart className="w-2.5 h-2.5" /> Core Metrics
                        </Badge>
                    </div>

                    {!lastAnalysis ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-4 opacity-40">
                            <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center">
                                <Search className="h-8 w-8 text-slate-300" />
                            </div>
                            <div className="space-y-2">
                                <p className="text-[10px] font-black uppercase tracking-widest leading-loose">No current intelligence data</p>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 rounded-xl text-[9px] font-black uppercase tracking-widest border-slate-200"
                                    onClick={() => handleApplyWithInstruction('/insights')}
                                >
                                    Run Deep Analysis
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <ScrollArea className="flex-1 -mx-2 px-2">
                            <div className="space-y-6 pb-6">
                                {/* Score Dashboard */}
                                <div className="grid grid-cols-3 gap-2">
                                    {[
                                        { label: 'Clarity', score: lastAnalysis.quality_index?.clarity, color: 'text-emerald-600', bg: 'bg-emerald-500' },
                                        { label: 'Structure', score: lastAnalysis.quality_index?.structure, color: 'text-blue-600', bg: 'bg-blue-500' },
                                        { label: 'Impact', score: lastAnalysis.quality_index?.impact, color: 'text-amber-600', bg: 'bg-amber-500' }
                                    ].map((m) => (
                                        <div key={m.label} className="p-3 rounded-2xl bg-white border border-slate-100 flex flex-col items-center gap-2 shadow-sm">
                                            <div className="text-[8px] font-black uppercase tracking-tighter text-slate-400">{m.label}</div>
                                            <div className={cn("text-xl font-black italic", m.color)}>{m.score ?? '??'}</div>
                                            <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                                                <div className={cn("h-full transition-all duration-1000", m.bg)} style={{ width: `${m.score}%` }} />
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* SWOT Analysis */}
                                {lastAnalysis.swot && (
                                    <div className="space-y-3">
                                        <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">Strategic SWOT Analysis</div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {Object.entries(lastAnalysis.swot).map(([key, items]: [string, any]) => (
                                                <div key={key} className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                                                    <div className={cn(
                                                        "text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5",
                                                        key === 'strengths' ? 'text-emerald-600' :
                                                            key === 'weaknesses' ? 'text-rose-600' :
                                                                key === 'opportunities' ? 'text-blue-600' : 'text-amber-600'
                                                    )}>
                                                        {key === 'strengths' && <Check className="h-3 w-3" />}
                                                        {key === 'weaknesses' && <X className="h-3 w-3" />}
                                                        {key === 'opportunities' && <Sparkles className="h-3 w-3" />}
                                                        {key === 'threats' && <Zap className="h-3 w-3" />}
                                                        {key}
                                                    </div>
                                                    <div className="space-y-1">
                                                        {(Array.isArray(items) ? items : []).slice(0, 3).map((item: string, i: number) => (
                                                            <div key={i} className="text-[9px] font-medium text-slate-600 flex gap-1.5">
                                                                <span className="opacity-40">•</span> {item}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Key Recommendations */}
                                {lastAnalysis.recommendations && lastAnalysis.recommendations.length > 0 && (
                                    <div className="space-y-3">
                                        <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">Optimization Roadmap</div>
                                        <div className="space-y-2">
                                            {lastAnalysis.recommendations.map((rec: string, i: number) => (
                                                <div key={i} className="group p-3 rounded-2xl bg-white border border-slate-100 flex gap-3 hover:border-fuchsia-200 transition-all cursor-pointer" onClick={() => handleApplyWithInstruction(rec)}>
                                                    <div className="h-5 w-5 rounded-lg bg-fuchsia-50 text-fuchsia-600 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-fuchsia-100">
                                                        <Sparkles className="h-3 w-3" />
                                                    </div>
                                                    <div className="text-[10px] font-bold text-slate-700 leading-relaxed italic">"{rec}"</div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </ScrollArea>
                    )}
                </div>
            ) : (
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
            )}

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
                {showQuickActions && (activeTab as string) === 'write' && (
                    <QuickActionsBar
                        isLoading={isLoading}
                        onAction={(prompt) => { handleApplyWithInstruction(prompt); setShowQuickActions(false); }}
                    />
                )}
                <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageSelect}
                    accept="image/*"
                    className="hidden"
                />
                {(selectedText || selectedImage) && (
                    <div className="mb-2 p-2 bg-slate-50 border border-slate-100 rounded-lg flex items-center justify-between text-[9px] animate-in fade-in slide-in-from-bottom-1 duration-300">
                        {selectedImage ? (
                            <div className="flex items-center gap-2">
                                <div className="h-6 w-6 rounded bg-indigo-100 flex items-center justify-center overflow-hidden border border-indigo-200">
                                    <img
                                        src={`data:${selectedImage.mimeType};base64,${selectedImage.data}`}
                                        className="h-full w-full object-cover"
                                        alt="Upload preview"
                                    />
                                </div>
                                <span className="text-indigo-700 font-bold uppercase tracking-widest text-[8px]">Image Attached for Vision Analysis</span>
                                <button onClick={() => setSelectedImage(null)} className="ml-auto text-slate-400 hover:text-rose-500">
                                    <X className="h-3 w-3" />
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className="flex items-center gap-2 text-slate-400 font-bold uppercase tracking-widest">
                                    <div className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                                    Selected Context
                                </div>
                                <span className="text-indigo-600 font-bold truncate max-w-[140px] italic">
                                    "{selectedText.slice(0, 30)}{selectedText.length > 30 ? '…' : ''}"
                                </span>
                            </>
                        )}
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
                        placeholder={selectedImage ? "Describe this screenshot or click Send to analyze..." : (activeTab as string) === 'chat' ? "Ask a question about this document..." : "Describe what to do… (Enter to send)"}
                        value={instruction}
                        onChange={(e) => setInstruction(e.target.value)}
                        className="relative min-h-[68px] max-h-[140px] resize-none focus-visible:ring-indigo-200 focus-visible:ring-1 focus-visible:ring-offset-0 rounded-xl border-slate-200/60 bg-white/70 backdrop-blur-md shadow-2xl shadow-slate-200/50 font-medium text-[12px] leading-relaxed px-3 pt-2.5 pb-9 placeholder:text-slate-400 placeholder:text-[10px] transition-all"
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleApply(); } }}
                    />
                    <div className="absolute bottom-2 left-2 right-2 flex items-center gap-1.5 z-10">
                        {(activeTab as string) === 'write' && (
                            <>
                                <button
                                    type="button"
                                    className={cn("h-7 w-7 rounded-lg flex items-center justify-center transition-all shrink-0 shadow-sm",
                                        showQuickActions ? "text-white bg-indigo-500 scale-110" : "text-slate-400 bg-white border border-slate-100 hover:text-indigo-600 hover:border-indigo-100")}
                                    onClick={() => setShowQuickActions(p => !p)}
                                    title="Quick actions"
                                >
                                    <Zap className={cn("h-3.5 w-3.5", showQuickActions && "animate-pulse")} />
                                </button>
                                <button
                                    type="button"
                                    className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-400 bg-white border border-slate-100 hover:text-indigo-600 hover:border-indigo-100 transition-all shrink-0 shadow-sm"
                                    onClick={() => fileInputRef.current?.click()}
                                    title="Analyze screenshot (Vision)"
                                >
                                    <ImageIcon className="h-3.5 w-3.5" />
                                </button>
                            </>
                        )}
                        <ModelSelector selectedModel={selectedModel} onSelect={setSelectedModel} activeTab={activeTab} />
                        <button
                            type="button"
                            onClick={isLoading ? () => abortControllerRef.current?.abort() : handleApply}
                            className={cn(
                                "h-7 w-7 rounded-lg flex items-center justify-center transition-all shadow-lg shadow-black/10 shrink-0 ml-auto",
                                isLoading
                                    ? "bg-rose-500 hover:bg-rose-600 text-white"
                                    : "bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700/50 hover:from-black hover:to-slate-900 text-white disabled:opacity-40 disabled:scale-95 active:scale-90"
                            )}
                            title={isLoading ? "Stop generating" : "Send (Enter)"}
                            disabled={!isLoading && !instruction.trim() && !selectedImage}
                        >
                            {isLoading ? <X className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                        </button>
                    </div>
                </div>

                {/* AI Status Dashboard */}
                <div className="p-4 bg-slate-50/80 backdrop-blur-md border-t border-slate-100 space-y-3 z-20 shrink-0">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-1.5">
                                <div className={cn("h-1.5 w-1.5 rounded-full shadow-[0_0_8px]", isLoading ? "bg-amber-400 animate-pulse shadow-amber-400" : "bg-emerald-500 shadow-emerald-500")} />
                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{isLoading ? 'Processing' : 'AI Signal Live'}</span>
                            </div>
                            <div className="h-3 w-px bg-slate-200" />
                            <div className="flex items-center gap-1.2">
                                <Cpu size={10} className="text-slate-400" />
                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{selectedModel === 'groq' ? 'Groq Llama 3' : 'Gemini 1.5'}</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-1 text-slate-300">
                            <Workflow size={10} />
                            <span className="text-[8px] font-bold uppercase tracking-tight">Agentic v2.5</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={async () => {
                                if (!documentId) return;
                                try {
                                    setIsLoading(true);
                                    await apiClient.indexDocument(documentId);
                                    toast.success('Intelligence Synced', {
                                        description: 'Semantic memory updated with latest structural changes.'
                                    });
                                } catch (err) {
                                    toast.error('Sync Failed');
                                } finally {
                                    setIsLoading(false);
                                }
                            }}
                            className="flex items-center justify-center gap-2 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-[9px] font-black uppercase tracking-widest hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-all active:scale-95 shadow-sm"
                        >
                            <Search size={12} />
                            Sync Memory
                        </button>
                        <button
                            onClick={async () => {
                                if (!documentId) return;
                                if (!confirm("Are you sure you want to purge the semantic memory for this document?")) return;
                                try {
                                    setIsLoading(true);
                                    await apiClient.clearIndex(documentId);
                                    toast.success('Memory Purged', {
                                        description: 'All local document vector indices have been removed.'
                                    });
                                } catch (err) {
                                    toast.error('Purge Failed');
                                } finally {
                                    setIsLoading(false);
                                }
                            }}
                            className="flex items-center justify-center gap-2 py-2 rounded-xl bg-white border border-slate-200 text-slate-500 text-[9px] font-black uppercase tracking-widest hover:bg-rose-50 hover:text-rose-600 hover:border-rose-100 transition-all active:scale-95 shadow-sm"
                        >
                            <X size={12} />
                            Purge Memory
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
