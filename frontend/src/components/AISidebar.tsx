import React, { useState, useRef, useEffect, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import {
    X,
    Send,
    Sparkles,
    Loader2,
    Bot,
    User,
    Wand2,
    ImageIcon,
    BarChart,
    Search,
    RotateCcw,
    Maximize2,
    Minimize2,
    SpellCheck,
    Plus,
    ChevronDown,
    FileText,
    Database,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { useDocumentStore } from '@/stores/documentStore';
import { Editor } from '@tiptap/react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { ScrollArea } from './ui/scroll-area';

interface AISidebarProps {
    isOpen: boolean;
    onClose: () => void;
    editor: Editor | null;
}

interface SidebarCommand {
    id: string;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    text?: string;
}

interface QuickAction {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    prompt: string;
}

const QUICK_ACTIONS: QuickAction[] = [
    { label: 'Summarize',   icon: FileText,   prompt: 'Summarize the entire document into a concise executive summary.' },
    { label: 'Improve',     icon: Wand2,      prompt: 'Improve the writing quality, clarity, and professional tone of the entire document.' },
    { label: 'Examples',    icon: Plus,       prompt: 'Add relevant real-world examples to support the main points in the document.' },
    { label: 'Grammar',     icon: SpellCheck, prompt: 'Fix all grammar, spelling, and punctuation errors in the document.' },
    { label: 'Expand',      icon: Maximize2,  prompt: 'Expand and elaborate on the existing content with more detail and depth.' },
    { label: 'Shorten',     icon: Minimize2,  prompt: 'Shorten and condense the document while preserving all key information.' },
];

// Step labels shown during AI processing
const PROCESSING_STEPS = [
    'Reading document...',
    'Generating content...',
    'Applying changes...',
];

export function AISidebar({ isOpen, onClose, editor }: AISidebarProps) {
    const [instruction, setInstruction] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [selectedModel, setSelectedModel] = useState<string>('groq');
    const [processingStep, setProcessingStep] = useState(0);
    const [showContext, setShowContext] = useState(false);

    // Slash Command State
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [suggestionQuery, setSuggestionQuery] = useState('');
    const [suggestionIndex, setSuggestionIndex] = useState(0);

    const {
        documentId,
        chatMessages,
        addChatMessage,
        loadChatHistory,
        ragStatus,
        wordCount,
        characterCount,
    } = useDocumentStore();

    const scrollRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const stepTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // ── Sidebar command registry ──────────────────────────────────────────────
    const SIDEBAR_COMMANDS: SidebarCommand[] = useMemo(() => [
        { id: 'write',    title: '/write',    description: 'Write or expand content',   icon: Sparkles, text: '/write '    },
        { id: 'visuals',  title: '/visuals',  description: 'Generate visuals',          icon: ImageIcon, text: '/visuals ' },
        { id: 'format',   title: '/format',   description: 'Apply formatting',          icon: Wand2,    text: '/format '   },
        { id: 'research', title: '/research', description: 'Research and citations',    icon: Search,   text: '/research ' },
        { id: 'insights', title: '/insights', description: 'Document analysis',         icon: BarChart, text: '/insights ' },
    ], []);

    const [selectedText, setSelectedText] = useState('');

    // Sync selected text from editor
    useEffect(() => {
        if (!editor) return;
        const updateSelection = () => {
            const { from, to, empty } = editor.state.selection;
            setSelectedText(empty ? '' : editor.state.doc.textBetween(from, to, ' '));
        };
        editor.on('selectionUpdate', updateSelection);
        return () => editor.off('selectionUpdate', updateSelection);
    }, [editor]);

    // Slash-command suggestion detection
    const currentSuggestions = useMemo(() => {
        if (!suggestionQuery) return SIDEBAR_COMMANDS;
        return SIDEBAR_COMMANDS.filter(c =>
            c.title.toLowerCase().includes(suggestionQuery.toLowerCase())
        );
    }, [suggestionQuery, SIDEBAR_COMMANDS]);

    useEffect(() => {
        const lastWord = instruction.split(/\s+/).pop() || '';
        if (lastWord.startsWith('/')) {
            setShowSuggestions(true);
            setSuggestionQuery(lastWord.slice(1));
        } else {
            setShowSuggestions(false);
        }
    }, [instruction]);

    const handleSelectSuggestion = (suggestion: SidebarCommand) => {
        const words = instruction.split(/\s+/);
        words.pop();
        setInstruction([...words, suggestion.text || ''].join(' ').trimStart());
        setShowSuggestions(false);
        setSuggestionIndex(0);
        textareaRef.current?.focus();
    };

    // Load chat history on open
    useEffect(() => {
        if (documentId) loadChatHistory(documentId);
    }, [documentId, loadChatHistory]);

    // Handle external toggle events (e.g. BubbleMenu "Ask AI")
    useEffect(() => {
        const handler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (detail?.instruction) {
                setInstruction(detail.instruction);
                textareaRef.current?.focus();
            }
        };
        window.addEventListener('toggle-ai-sidebar', handler);
        return () => window.removeEventListener('toggle-ai-sidebar', handler);
    }, []);

    // Auto-scroll chat to bottom
    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [chatMessages, isOpen, isLoading]);

    // Progressive step labels during loading
    useEffect(() => {
        if (isLoading) {
            setProcessingStep(0);
            stepTimerRef.current = setInterval(() => {
                setProcessingStep(prev => (prev < PROCESSING_STEPS.length - 1 ? prev + 1 : prev));
            }, 1200);
        } else {
            if (stepTimerRef.current) clearInterval(stepTimerRef.current);
        }
        return () => {
            if (stepTimerRef.current) clearInterval(stepTimerRef.current);
        };
    }, [isLoading]);

    // ── Quick action handler ──────────────────────────────────────────────────
    const handleQuickAction = (action: QuickAction) => {
        setInstruction(action.prompt);
        // Auto-submit after state update
        setTimeout(() => {
            handleApplyWithInstruction(action.prompt);
        }, 50);
    };

    // ── Main apply logic ──────────────────────────────────────────────────────
    const handleApplyWithInstruction = async (overrideInstruction?: string) => {
        const currentInstruction = overrideInstruction ?? instruction;
        if (!editor || !currentInstruction.trim() || !documentId) return;

        if (!overrideInstruction) setInstruction('');

        addChatMessage({
            id: Date.now().toString(),
            role: 'user',
            content: currentInstruction,
            timestamp: Date.now(),
        });
        apiClient.saveChatMessage(documentId, 'user', currentInstruction).catch(console.error);

        setIsLoading(true);

        try {
            const currentHtml = editor.getHTML();

            // Route questions (ending with '?' or /insights, /research) to RAG chat
            const isQuestion = currentInstruction.trim().endsWith('?') ||
                currentInstruction.toLowerCase().startsWith('/insights') ||
                currentInstruction.toLowerCase().startsWith('/research');
            const canUseRag = ragStatus?.status === 'ready';

            if (isQuestion && canUseRag) {
                // RAG-powered question answering — does NOT modify the document
                const result = await apiClient.ragChatQuery(documentId, currentInstruction);
                const answer = result?.answer || 'No answer returned.';
                addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: answer, timestamp: Date.now() });
                return;
            }

            // Standard document editing flow
            const response = await apiClient.editDocument(documentId, currentHtml, currentInstruction, selectedModel);

            if (response.page_settings) {
                const settings = response.page_settings;
                const setPageSettings = useDocumentStore.getState().setPageSettings;
                if (settings.margins)    setPageSettings({ margins: { ...useDocumentStore.getState().pageSettings.margins, ...settings.margins } });
                if (settings.headerSize) setPageSettings({ headerSize: settings.headerSize });
                if (settings.footerSize) setPageSettings({ footerSize: settings.footerSize });
                if (settings.size)       setPageSettings({ size: settings.size });
                if (settings.orientation) setPageSettings({ orientation: settings.orientation });
            }

            if (response.html) {
                const aiMessage = response.message || 'Document updated.';
                const isWarning = aiMessage.startsWith('⚠️') || aiMessage.toLowerCase().includes('quota');

                if (isWarning) {
                    toast.warning(aiMessage.replace('⚠️ ', '').split('.')[0], { duration: 6000 });
                    if (aiMessage.toLowerCase().includes('quota')) setSelectedModel('groq');
                    addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: aiMessage, timestamp: Date.now() });
                    apiClient.saveChatMessage(documentId, 'assistant', aiMessage).catch(console.error);
                } else {
                    const PAGE_BREAK_PATTERN = /<hr\s+class=["']page-break["']\s*\/?>/gi;
                    const PAGE_BREAK = '<hr class="page-break">';

                    const newPages = response.html
                        .split(PAGE_BREAK_PATTERN)
                        .map((p: string) => p.trim())
                        .filter((p: string) => p.length > 0);

                    const insertMode: string = response.insert_mode || (response.append_mode ? 'append' : 'replace');

                    let finalHtml: string;
                    if (insertMode === 'prepend') {
                        const existingPages = editor.getHTML().split(PAGE_BREAK_PATTERN).map((p: string) => p.trim()).filter(Boolean);
                        finalHtml = [...newPages, ...existingPages].join(PAGE_BREAK);
                    } else if (insertMode === 'append') {
                        const existingPages = editor.getHTML().split(PAGE_BREAK_PATTERN).map((p: string) => p.trim()).filter(Boolean);
                        finalHtml = [...existingPages, ...newPages].join(PAGE_BREAK);
                    } else {
                        finalHtml = newPages.join(PAGE_BREAK);
                    }

                    editor.commands.setContent(finalHtml);

                    const modeLabel = insertMode === 'prepend' ? 'Prepended' : insertMode === 'append' ? 'Added' : 'Applied';
                    toast.success(`${modeLabel}${newPages.length > 1 ? ` (${newPages.length} pages)` : ''}`);

                    addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: aiMessage, timestamp: Date.now() });
                    apiClient.saveChatMessage(documentId, 'assistant', aiMessage).catch(console.error);
                }
            }
        } catch (error: unknown) {
            const errMsg = (error as { message?: string })?.message || '';
            const isQuota = errMsg.toLowerCase().includes('quota') ||
                errMsg.toLowerCase().includes('resource_exhausted') ||
                errMsg.includes('429');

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
        }
    };

    const handleApply = () => handleApplyWithInstruction();

    // ── RAG status badge ──────────────────────────────────────────────────────
    const ragBadge = () => {
        const status = ragStatus?.status ?? 'idle';
        if (status === 'ready')    return { label: 'Indexed',    cls: 'bg-emerald-50 text-emerald-600', dot: 'bg-emerald-500' };
        if (status === 'indexing') return { label: 'Indexing…',  cls: 'bg-amber-50 text-amber-600 animate-pulse', dot: 'bg-amber-400' };
        return                            { label: 'Not indexed', cls: 'bg-slate-50 text-slate-400', dot: 'bg-slate-300' };
    };
    const rag = ragBadge();

    if (!isOpen) return null;

    return (
        <div className="w-full h-full border-l sidebar-glass flex flex-col shadow-2xl z-40 transition-all animate-in slide-in-from-right duration-500 relative bg-white/5 overflow-hidden">
            {/* Background pattern */}
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[radial-gradient(#6366f1_1px,transparent_1px)] [background-size:20px_20px]" />

            {/* ── Header ───────────────────────────────────────────────────── */}
            <div className="p-3 border-b bg-white/40 backdrop-blur-xl flex items-center justify-between z-10 shrink-0">
                <div className="flex items-center gap-2">
                    <div className="bg-gradient-to-br from-indigo-600 to-violet-700 p-1.5 rounded-lg shadow-md shadow-indigo-500/20 ring-1 ring-white/20">
                        <Sparkles className="h-3 w-3 text-white" />
                    </div>
                    <div>
                        <h3 className="font-black text-[10px] uppercase tracking-wider text-slate-800">Co-Pilot</h3>
                        <div className="flex items-center gap-1.5 mt-0.5">
                            <div className="h-1 w-1 rounded-full bg-green-500 animate-pulse" />
                            <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground/50">Online</span>
                            {/* RAG status badge */}
                            <div className={cn(
                                "flex items-center gap-1 text-[7px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-full ml-1",
                                rag.cls
                            )}>
                                <div className={cn("h-1 w-1 rounded-full shrink-0", rag.dot)} />
                                {rag.label}
                            </div>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-1">
                    <select
                        value={selectedModel}
                        onChange={(e) => setSelectedModel(e.target.value)}
                        className="text-[9px] font-bold uppercase tracking-wider border border-slate-200 rounded-lg px-2 py-1 bg-white/80 text-slate-600 cursor-pointer hover:border-indigo-300 transition-colors focus:outline-none focus:ring-1 focus:ring-indigo-400"
                    >
                        <option value="groq">⚡ Groq Llama</option>
                        <option value="gemini-flash">✦ Gemini 2.0 Flash</option>
                        <option value="gemini-pro">✦ Gemini Thinking</option>
                    </select>
                    <Button variant="ghost" size="icon" onClick={onClose}
                        className="h-7 w-7 rounded-full hover:bg-rose-50 hover:text-rose-600 transition-colors">
                        <X className="h-3.5 w-3.5" />
                    </Button>
                </div>
            </div>

            {/* ── Document context collapsible ──────────────────────────────── */}
            <div className="border-b z-10 shrink-0">
                <button
                    onClick={() => setShowContext(prev => !prev)}
                    className="w-full flex items-center justify-between px-4 py-2 text-[9px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-600 hover:bg-slate-50/50 transition-colors"
                >
                    <div className="flex items-center gap-1.5">
                        <Database className="h-3 w-3" />
                        <span>Document Context</span>
                    </div>
                    <ChevronDown className={cn("h-3 w-3 transition-transform duration-200", showContext && "rotate-180")} />
                </button>
                {showContext && (
                    <div className="px-4 pb-3 space-y-1.5 text-[10px] text-slate-500 bg-slate-50/50 animate-in fade-in slide-in-from-top-1 duration-200">
                        <div className="flex justify-between">
                            <span>Words</span>
                            <span className="font-bold text-slate-700">{wordCount?.toLocaleString() ?? 0}</span>
                        </div>
                        <div className="flex justify-between">
                            <span>Characters</span>
                            <span className="font-bold text-slate-700">{characterCount?.toLocaleString() ?? 0}</span>
                        </div>
                        <div className="flex justify-between">
                            <span>RAG status</span>
                            <span className={cn("font-bold capitalize", rag.cls.split(' ')[1])}>
                                {ragStatus?.status ?? 'idle'}
                                {ragStatus?.chunks_count ? ` (${ragStatus.chunks_count} chunks)` : ''}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span>Model</span>
                            <span className="font-bold text-slate-700">
                                {selectedModel === 'groq' ? 'Groq Llama' :
                                 selectedModel === 'gemini-flash' ? 'Gemini 2.0 Flash' : 'Gemini Thinking'}
                            </span>
                        </div>
                    </div>
                )}
            </div>

            {/* ── Chat Area ────────────────────────────────────────────────── */}
            <ScrollArea className="flex-1">
                <div className="p-4 space-y-6" ref={scrollRef}>
                    {chatMessages.length === 0 && (
                        <div className="py-10 flex flex-col items-center text-center space-y-4 opacity-40">
                            <div className="h-14 w-14 rounded-[2rem] bg-slate-100 flex items-center justify-center">
                                <Bot className="h-7 w-7 text-slate-400" />
                            </div>
                            <div className="space-y-1">
                                <p className="text-sm font-bold text-slate-500">AI Co-Pilot Ready</p>
                                <p className="text-[9px] uppercase tracking-widest font-black text-slate-400">
                                    Type an instruction or use a quick action
                                </p>
                            </div>
                        </div>
                    )}

                    {chatMessages.map((msg) => (
                        <div
                            key={msg.id}
                            className={cn(
                                "flex gap-3 max-w-[95%] animate-in fade-in slide-in-from-bottom-2 duration-500",
                                msg.role === 'user' ? "ml-auto flex-row-reverse" : "mr-auto"
                            )}
                        >
                            <div className={cn(
                                "h-7 w-7 rounded-lg flex items-center justify-center shrink-0 shadow-md ring-1 ring-white",
                                msg.role === 'user'
                                    ? "bg-gradient-to-br from-indigo-600 to-violet-700 text-white shadow-indigo-500/20"
                                    : "bg-white border border-slate-100 text-indigo-600 shadow-slate-200/50"
                            )}>
                                {msg.role === 'user' ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
                            </div>

                            <div className={cn("space-y-1 flex-1 min-w-0", msg.role === 'user' ? "text-right" : "text-left")}>
                                <div className={cn(
                                    "p-3 rounded-2xl text-[12px] leading-relaxed shadow-lg ring-1 transition-all",
                                    msg.role === 'user'
                                        ? "bg-indigo-600 text-white rounded-tr-none ring-indigo-500/50 shadow-indigo-500/10 font-medium"
                                        : "bg-white/80 border border-white/60 backdrop-blur-md ring-slate-100 rounded-tl-none text-slate-700"
                                )}>
                                    {msg.role === 'assistant' ? (
                                        <ReactMarkdown
                                            remarkPlugins={[remarkGfm]}
                                            className="prose prose-xs max-w-none text-slate-700 [&>p]:mb-1.5 [&>p:last-child]:mb-0 [&>ul]:mt-1 [&>ul]:mb-1 [&>ol]:mt-1 [&>ol]:mb-1 [&>h1]:text-sm [&>h2]:text-sm [&>h3]:text-xs [&>code]:text-[11px] [&>pre]:text-[11px]"
                                        >
                                            {msg.content}
                                        </ReactMarkdown>
                                    ) : (
                                        <span className="font-medium">{msg.content}</span>
                                    )}
                                </div>
                                <div className={cn(
                                    "flex items-center gap-1.5 px-1 text-[8px] font-black uppercase tracking-widest opacity-60",
                                    msg.role === 'user' ? "flex-row-reverse" : "flex-row"
                                )}>
                                    <span className={msg.role === 'user' ? "text-indigo-600" : "text-slate-500"}>
                                        {msg.role === 'user' ? 'You' : 'AI'}
                                    </span>
                                    <div className="h-0.5 w-0.5 rounded-full bg-slate-300" />
                                    <span className="text-slate-400">
                                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))}

                    {/* Progressive loading indicator */}
                    {isLoading && (
                        <div className="flex gap-2 mr-auto max-w-[85%] animate-in fade-in slide-in-from-bottom-2 duration-300">
                            <div className="h-7 w-7 rounded-lg bg-white border border-indigo-100 flex items-center justify-center shrink-0 shadow-sm animate-pulse">
                                <Bot className="h-3.5 w-3.5 text-indigo-600" />
                            </div>
                            <div className="bg-indigo-50/50 border border-indigo-100/50 p-3 rounded-2xl rounded-tl-none backdrop-blur-sm flex items-center gap-3">
                                <div className="flex gap-1">
                                    <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.3s]" />
                                    <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.15s]" />
                                    <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce" />
                                </div>
                                <span className="text-[8px] font-black text-indigo-600 uppercase tracking-widest transition-all duration-500">
                                    {PROCESSING_STEPS[processingStep]}
                                </span>
                            </div>
                        </div>
                    )}
                </div>
            </ScrollArea>

            {/* ── Slash command suggestions ─────────────────────────────────── */}
            {showSuggestions && currentSuggestions.length > 0 && (
                <div className="absolute bottom-[220px] left-4 right-4 z-50 animate-in slide-in-from-bottom-1 fade-in duration-200">
                    <div className="bg-white border border-slate-200 rounded-lg shadow-xl p-1 overflow-hidden ring-1 ring-black/5">
                        <div className="max-h-[180px] overflow-y-auto space-y-px">
                            {currentSuggestions.map((suggestion, index) => (
                                <button
                                    key={suggestion.id}
                                    className={cn(
                                        "group flex w-full items-center justify-between px-3 py-1.5 rounded-md text-left transition-all",
                                        index === suggestionIndex ? "bg-indigo-600 text-white" : "hover:bg-slate-50"
                                    )}
                                    onClick={() => handleSelectSuggestion(suggestion)}
                                    onMouseEnter={() => setSuggestionIndex(index)}
                                >
                                    <span className="text-[11px] font-bold tracking-tight">{suggestion.title}</span>
                                    <span className={cn(
                                        "text-[8px] font-medium uppercase tracking-widest opacity-50",
                                        index === suggestionIndex ? "text-white" : "text-slate-400"
                                    )}>Command</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* ── Input Area ───────────────────────────────────────────────── */}
            <div className="p-4 pt-2 border-t bg-white z-20 shrink-0">
                {/* Quick action chips */}
                <div className="flex flex-wrap gap-1.5 mb-3">
                    {QUICK_ACTIONS.map((action) => (
                        <button
                            key={action.label}
                            disabled={isLoading}
                            onClick={() => handleQuickAction(action)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border border-slate-200 bg-white hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            <action.icon className="h-2.5 w-2.5" />
                            {action.label}
                        </button>
                    ))}
                </div>

                {/* Selected text context indicator */}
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

                {/* Instruction textarea */}
                <div className="relative group mb-3">
                    <div className="absolute inset-0 bg-indigo-500 rounded-xl blur-2xl opacity-0 group-focus-within:opacity-5 transition duration-700" />
                    <Textarea
                        ref={textareaRef}
                        placeholder="Describe what to do… (or ask a question ending with ?)"
                        value={instruction}
                        onChange={(e) => setInstruction(e.target.value)}
                        className="relative min-h-[72px] max-h-[140px] resize-none focus-visible:ring-indigo-500 focus-visible:ring-offset-0 rounded-xl border-white/80 bg-white/80 backdrop-blur-sm shadow-lg shadow-slate-200/50 font-medium text-[12px] leading-relaxed p-4 placeholder:text-slate-400 placeholder:text-[10px] transition-all ring-1 ring-slate-100"
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleApply();
                            }
                        }}
                    />
                </div>

                <div className="flex gap-2">
                    <Button
                        className="flex-1 h-9 bg-slate-900 hover:bg-black text-white rounded-xl shadow-lg active:scale-[0.98] transition-all"
                        onClick={handleApply}
                        disabled={isLoading || !instruction.trim()}
                    >
                        {isLoading
                            ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            : <Send className="h-3.5 w-3.5" />
                        }
                    </Button>
                    <Button
                        variant="ghost"
                        className="h-9 w-9 rounded-xl border border-slate-100 bg-white hover:bg-slate-50 text-slate-400"
                        onClick={() => setInstruction('')}
                    >
                        <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                </div>
            </div>
        </div>
    );
}
