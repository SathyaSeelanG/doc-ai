import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bot, User, Copy, Undo2, ChevronUp, StopCircle, ArrowRight, Sparkles, ShieldCheck } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Editor } from '@tiptap/react';
import type { StoreChatMessage } from '@/stores/chatStore';

const MODEL_LABELS: Record<string, string> = {
    'groq': 'Groq Llama',
    'gemini-flash': 'Gemini Flash',
    'gemini-pro': 'Gemini Pro',
};

interface ChatMessageListProps {
    messages: StoreChatMessage[];
    isLoading: boolean;
    elapsedSeconds: number;
    selectedModel: string;
    abortControllerRef: React.RefObject<AbortController | null>;
    editor: Editor | null;
    hasOlderMessages: boolean;
    documentId: string | null;
    onLoadOlder: () => void;
    scrollRef: React.RefObject<HTMLDivElement>;
    onSuggestionClick?: (prompt: string) => void;
}

export function ChatMessageList({
    messages,
    isLoading,
    elapsedSeconds,
    selectedModel,
    abortControllerRef,
    editor,
    hasOlderMessages,
    documentId,
    onLoadOlder,
    scrollRef,
    onSuggestionClick,
}: ChatMessageListProps) {
    return (
        <ScrollArea className="flex-1">
            <div className="p-4 space-y-6" ref={scrollRef}>
                {/* Load older messages */}
                {hasOlderMessages && documentId && (
                    <button
                        onClick={onLoadOlder}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400 hover:text-indigo-600 border border-slate-100 rounded-lg hover:border-indigo-200 hover:bg-indigo-50/30 transition-all"
                    >
                        <ChevronUp className="h-3 w-3" /> Load older messages
                    </button>
                )}

                {messages.length === 0 && (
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

                {messages.map((msg) => (
                    <div
                        key={msg.id}
                        className={cn(
                            "group flex gap-3 max-w-[95%] animate-in fade-in slide-in-from-bottom-2 duration-500",
                            msg.role === 'user' ? "ml-auto flex-row-reverse" : "mr-auto"
                        )}
                    >
                        <div className={cn(
                            "h-8 w-8 rounded-xl flex items-center justify-center shrink-0 shadow-lg ring-2 ring-white transition-transform group-hover:scale-105",
                            msg.role === 'user'
                                ? "bg-gradient-to-br from-indigo-500 via-indigo-600 to-indigo-700 text-white shadow-indigo-500/30"
                                : "bg-white border border-slate-100 text-indigo-600 shadow-slate-200/40"
                        )}>
                            {msg.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                        </div>

                        <div className={cn("space-y-1 flex-1 min-w-0", msg.role === 'user' ? "text-right" : "text-left")}>
                            <div className={cn(
                                "p-4 rounded-3xl text-[13px] leading-relaxed shadow-xl border backdrop-blur-md transition-all",
                                msg.role === 'user'
                                    ? "bg-gradient-to-br from-indigo-500 to-indigo-700 text-white rounded-tr-none border-indigo-400 shadow-indigo-500/10 font-medium"
                                    : "bg-white/90 border-white/80 rounded-tl-none text-slate-700 shadow-slate-200/10"
                            )}>
                                {msg.role === 'assistant' ? (
                                    <div className="text-slate-700 ai-prose-response">
                                        {msg.content.includes('🛡️ **AI Sentinel Audit:**') ? (
                                            <div className="space-y-3">
                                                <div className={cn(
                                                    "flex items-center gap-3 p-3 rounded-2xl border animate-in zoom-in-95 duration-500 shadow-sm",
                                                    msg.content.includes('PASS')
                                                        ? "bg-emerald-50/50 border-emerald-100 text-emerald-800"
                                                        : "bg-rose-50/50 border-rose-100 text-rose-800"
                                                )}>
                                                    <div className={cn(
                                                        "h-8 w-8 rounded-full flex items-center justify-center shrink-0 shadow-sm",
                                                        msg.content.includes('PASS') ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"
                                                    )}>
                                                        <ShieldCheck className="h-4 w-4" />
                                                    </div>
                                                    <div className="flex-1">
                                                        <div className="text-[10px] font-black uppercase tracking-widest flex items-center justify-between">
                                                            <span>Quality Audit</span>
                                                            <span className={cn(
                                                                "px-2 py-0.5 rounded-full text-[9px]",
                                                                msg.content.includes('PASS') ? "bg-emerald-500/10" : "bg-rose-500/10"
                                                            )}>
                                                                {msg.content.match(/Score: (\d+)%/)?.[1]}% Efficiency
                                                            </span>
                                                        </div>
                                                        <div className="text-xs font-bold mt-0.5">
                                                            {msg.content.includes('PASS') ? 'VALIDATED' : 'IMPROVEMENT REQUIRED'}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="text-[12px] px-1 text-slate-600 leading-relaxed font-medium italic">
                                                    {msg.content.split('\n\n')[1]}
                                                </div>
                                            </div>
                                        ) : (
                                            <ReactMarkdown
                                                remarkPlugins={[remarkGfm]}
                                                components={{
                                                    table: ({ node, ...props }) => <table {...props} />,
                                                    thead: ({ node, ...props }) => <thead {...props} />,
                                                    tbody: ({ node, ...props }) => <tbody {...props} />,
                                                    tr: ({ node, ...props }) => <tr {...props} />,
                                                    th: ({ node, ...props }) => <th {...props} />,
                                                    td: ({ node, ...props }) => <td {...props} />,
                                                }}
                                            >
                                                {msg.content}
                                            </ReactMarkdown>
                                        )}
                                    </div>
                                ) : (
                                    <span className="font-medium">{msg.content}</span>
                                )}
                            </div>

                            {/* AI Suggestions for the LAST message only */}
                            {msg.role === 'assistant' && msg.id === messages[messages.length - 1]?.id && !isLoading && (
                                <div className="flex flex-wrap gap-2 mt-3 animate-in fade-in slide-in-from-top-2 duration-700">
                                    {getSuggestionsForMessage(msg.content, msg.actionType).map((suggestion, idx) => (
                                        <button
                                            key={idx}
                                            onClick={() => onSuggestionClick?.(suggestion)}
                                            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-50 to-white border border-indigo-100/50 shadow-sm hover:border-indigo-300 hover:from-indigo-100 hover:to-indigo-50 text-[10px] font-bold text-indigo-700 transition-all hover:scale-105 active:scale-95 group/sug hover:shadow-md"
                                        >
                                            <Sparkles className="h-3 w-3 text-indigo-400 group-hover/sug:text-indigo-600 transition-colors" />
                                            {suggestion}
                                            <ArrowRight className="h-3 w-3 opacity-0 -ml-2 group-hover/sug:opacity-100 group-hover/sug:ml-0 transition-all" />
                                        </button>
                                    ))}
                                </div>
                            )}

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
                                {msg.role === 'assistant' && (
                                    <div className="flex items-center gap-1 ml-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button
                                            title="Copy response"
                                            onClick={() => {
                                                navigator.clipboard.writeText(msg.content);
                                                toast.success('Copied to clipboard');
                                            }}
                                            className="h-4 w-4 flex items-center justify-center rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                                        >
                                            <Copy className="h-2.5 w-2.5" />
                                        </button>
                                        {msg.actionType === 'html_update' && editor && (
                                            <button
                                                title="Undo this change"
                                                onClick={() => {
                                                    editor.commands.undo();
                                                    toast.success('Change undone');
                                                }}
                                                className="h-4 w-4 flex items-center justify-center rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                                            >
                                                <Undo2 className="h-2.5 w-2.5" />
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                ))}

                {/* Model-aware loading indicator */}
                {isLoading && (
                    <div className="flex gap-2 mr-auto max-w-[90%] animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <div className="h-7 w-7 rounded-lg bg-white border border-indigo-100 flex items-center justify-center shrink-0 shadow-sm animate-pulse">
                            <Bot className="h-3.5 w-3.5 text-indigo-600" />
                        </div>
                        <div className="bg-indigo-50/50 border border-indigo-100/50 p-3 rounded-2xl rounded-tl-none backdrop-blur-sm flex items-center gap-3">
                            <div className="flex gap-1">
                                <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.3s]" />
                                <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.15s]" />
                                <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce" />
                            </div>
                            <span className="text-[8px] font-black text-indigo-600 uppercase tracking-widest">
                                {elapsedSeconds >= 30
                                    ? `Still working… (${elapsedSeconds}s)`
                                    : `Asking ${MODEL_LABELS[selectedModel] ?? selectedModel}… (${elapsedSeconds}s)`
                                }
                            </span>
                            {elapsedSeconds >= 90 && (
                                <button
                                    onClick={() => abortControllerRef.current?.abort()}
                                    className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-600 text-[8px] font-black uppercase tracking-widest hover:bg-rose-100 transition-colors"
                                    title="Cancel request"
                                >
                                    <StopCircle className="h-2.5 w-2.5" /> Abort
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </ScrollArea>
    );
}

// ── Static Suggestion Engine ─────────────────────────────────────
function getSuggestionsForMessage(content: string, actionType?: string): string[] {
    const lower = content.toLowerCase();
    const suggestions: string[] = [];

    if (actionType === 'html_update' || lower.includes('added') || lower.includes('inserted') || lower.includes('updated')) {
        suggestions.push("Expand this section", "Add more details", "Generate an image for this");
        if (!lower.includes('conclusion')) suggestions.push("Add a conclusion at the end");
    } else if (lower.includes('explain') || lower.includes('definition')) {
        suggestions.push("Give examples", "Make it simpler", "Summarize this");
    } else if (lower.includes('table')) {
        suggestions.push("Add another column", "Convert to a list", "Analyze the data");
    } else {
        // Default suggestions
        suggestions.push("Make it more professional", "Check for grammar", "Summarize this document");
    }

    return suggestions.slice(0, 3); // Top 3
}
