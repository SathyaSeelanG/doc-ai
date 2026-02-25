/**
 * FloatingAIToolbar – appears above a text selection with quick AI actions.
 * Rendered inside the Tiptap BubbleMenu (position: selection).
 */
import { Editor } from '@tiptap/react';
import { BubbleMenu } from '@/components/editor/tiptap/BubbleMenu';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Wand2, Scissors, Maximize2, Languages, HelpCircle, Bot, User, Copy, Undo2, ChevronUp, StopCircle, ArrowRight, Sparkles, Loader2, Send, X } from 'lucide-react';
import React, { useState, useRef } from 'react';
import { apiClient } from '@/lib/api';
import { useDocumentStore } from '@/stores/documentStore';
import { useEditorStore } from '@/stores/editorStore';
import { usePlannerStore } from '@/stores/plannerStore';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface FloatingAIToolbarProps {
    editor: Editor;
}

const AI_ACTIONS = [
    { label: 'Improve', icon: Wand2, instruction: 'Improve the writing quality and clarity of the selected text. Make it more professional and engaging.' },
    { label: 'Shorten', icon: Scissors, instruction: 'Shorten the selected text while preserving all key meaning and information.' },
    { label: 'Expand', icon: Maximize2, instruction: 'Expand the selected text with more detail, examples and depth.' },
    { label: 'Translate', icon: Languages, instruction: 'Translate the selected text to formal English, keeping the original meaning intact.' },
    { label: 'Explain', icon: HelpCircle, instruction: 'Rewrite the selected text as a simple, clear explanation suitable for a general audience.' },
] as const;

export function FloatingAIToolbar({ editor }: FloatingAIToolbarProps): JSX.Element {
    const [loading, setLoading] = useState<string | null>(null);
    const [customPrompt, setCustomPrompt] = useState('');
    const abortControllerRef = useRef<AbortController | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const documentId = useDocumentStore((s) => s.documentId);
    const { totalPages, currentPage, selectedModel } = useEditorStore();
    const { startPlanning, setPlan } = usePlannerStore();

    const stopGeneration = () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
            abortControllerRef.current = null;
            setLoading(null);
        }
    };

    const handleAction = async (label: string, instruction: string) => {
        if (!documentId) return;
        const { from, to } = editor.state.selection;
        if (from === to) return;

        const selectedText = editor.state.doc.textBetween(from, to, '\n');

        if (loading) {
            stopGeneration();
            return;
        }

        setLoading(label);
        const reviewId = crypto.randomUUID();
        const abortCtrl = new AbortController();
        abortControllerRef.current = abortCtrl;

        try {
            let fullResult = '';

            // 1. Initial replacement with an empty review mark to anchor the streaming
            editor.chain().focus().command(({ tr, state }) => {
                const reviewMark = state.schema.marks.review.create({ id: reviewId, originalText: selectedText });
                tr.replaceWith(from, to, state.schema.text(' ', [reviewMark]));
                return true;
            }).run();

            const streamInstruction = label === 'custom'
                ? `${instruction}. IMPORTANT: Return ONLY the raw content to replace the selection with.`
                : `${instruction}. Return ONLY the processed version of the text. Do not explain.`;

            await apiClient.streamSmartEditDocument(
                {
                    doc_id: documentId,
                    html: editor.getHTML(),
                    instruction: streamInstruction,
                    model: selectedModel,
                    chat_history: [],
                    cursor_page: currentPage,
                    total_pages: totalPages,
                    selection_text: selectedText
                },
                (token) => {
                    fullResult += token;

                    // Update the review mark content in real-time
                    editor.commands.command(({ tr, state }) => {
                        const reviewMark = state.schema.marks.review.create({ id: reviewId, originalText: selectedText });
                        const content = state.schema.text(fullResult || ' ', [reviewMark]);

                        // We need to find where our review mark is now (it might have moved if other edits happened, 
                        // though unlikely during a focused stream)
                        let start = -1;
                        tr.doc.descendants((node, pos) => {
                            if (node.marks.some(m => m.type.name === 'review' && m.attrs.id === reviewId)) {
                                if (start === -1) start = pos;
                                return true;
                            }
                            return true;
                        });

                        if (start !== -1) {
                            // Find the end of this specific review mark cluster
                            let end = start;
                            tr.doc.nodesBetween(start, tr.doc.content.size, (node, pos) => {
                                if (node.marks.some(m => m.type.name === 'review' && m.attrs.id === reviewId)) {
                                    end = pos + node.nodeSize;
                                    return true;
                                }
                                return false;
                            });

                            tr.replaceWith(start, end, content);
                        }
                        return true;
                    });
                },
                () => {
                    setLoading(null);
                    abortControllerRef.current = null;
                    toast.success(`${label} applied! ✨`);
                    setCustomPrompt('');
                },
                (err) => {
                    setLoading(null);
                    abortControllerRef.current = null;
                    if (err !== 'aborted') {
                        toast.error(`Failed to ${label.toLowerCase()}`);
                    } else {
                        toast.info('Generation stopped');
                    }
                },
                abortCtrl.signal
            );
        } catch (err) {
            console.error(`${label} action failed:`, err);
            setLoading(null);
            abortControllerRef.current = null;
        }
    };

    const handleCustomPrompt = () => handleAction('custom', customPrompt);

    const handlePlan = async () => {
        try {
            setLoading('Plan');
            const { from, to } = editor.state.selection;
            const text = editor.state.doc.textBetween(from, to, ' ');
            if (!text.trim()) return;

            startPlanning();
            const plan = await apiClient.createPlan(documentId || '', text, editor.getHTML(), selectedModel);
            const planGoal = plan.goal || text;
            const stepsWithStatus = (plan.steps || []).map((s: any) => ({
                ...s,
                status: 'pending' as const,
            }));
            setPlan(planGoal, stepsWithStatus);
            toast.success("Strategy generated! Review Mission Control.");
        } catch (err) {
            console.error('Local Planning failed:', err);
            toast.error('Planning failed — please try again');
        } finally {
            setLoading(null);
        }
    };

    return (
        <BubbleMenu
            editor={editor}
            pluginKey="aiFloatingToolbar"
            shouldShow={({ editor: e, from, to }) => {
                return from !== to && e.isEditable;
            }}
        >
            <div className="flex flex-col bg-white overflow-hidden border border-purple-100 rounded-2xl shadow-[0_20px_50px_rgba(124,58,237,0.15)] p-1 gap-1 min-w-[340px] animate-in zoom-in-95 fade-in duration-300 slide-in-from-bottom-2">
                {/* Custom Prompt Row */}
                <div className="flex items-center gap-1 px-1.5 py-1">
                    <div className="flex-1 relative flex items-center group/float">
                        <div className="absolute inset-0 bg-purple-500/5 rounded-xl blur-md opacity-0 group-focus-within/float:opacity-100 transition-opacity" />
                        <Sparkles className="absolute left-2.5 h-3.5 w-3.5 text-purple-600 animate-pulse" />
                        <input
                            ref={inputRef}
                            type="text"
                            placeholder="Magic edit selection..."
                            value={customPrompt}
                            onChange={(e) => setCustomPrompt(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleCustomPrompt();
                                }
                            }}
                            className="w-full bg-purple-50/40 border border-purple-100/50 focus:border-purple-300 focus:bg-white focus:ring-4 focus:ring-purple-50 rounded-xl pl-8 pr-10 py-2 text-[11px] text-purple-900 placeholder:text-purple-300 font-bold transition-all shadow-inner"
                        />
                        <button
                            onClick={handleCustomPrompt}
                            className={cn(
                                "absolute right-1.5 h-7 w-7 rounded-lg flex items-center justify-center transition-all shadow-md active:scale-90",
                                loading === 'custom'
                                    ? "bg-rose-500 text-white"
                                    : "bg-gradient-to-br from-purple-500 to-indigo-600 text-white hover:from-purple-600 hover:to-indigo-700"
                            )}
                            disabled={!customPrompt.trim() && loading === null}
                        >
                            {loading === 'custom' ? <X className="h-3 w-3" /> : <Send className="h-3 w-3" />}
                        </button>
                    </div>
                </div>

                <Separator className="bg-purple-50" />

                {/* Quick Actions Row */}
                <div className="flex items-center gap-0.5 overflow-x-auto pb-0.5 scrollbar-none">
                    {AI_ACTIONS.map(({ label, icon: Icon, instruction }, i) => (
                        <React.Fragment key={label}>
                            <Button
                                variant="ghost"
                                size="sm"
                                className={cn(
                                    "h-7 px-2 gap-1.5 text-[10px] font-bold uppercase tracking-tight shrink-0",
                                    loading === label
                                        ? "text-rose-600 bg-rose-50"
                                        : "text-purple-600 hover:text-purple-900 hover:bg-purple-50"
                                )}
                                disabled={loading !== null && loading !== label}
                                onClick={() => handleAction(label, instruction)}
                            >
                                {loading === label
                                    ? <X className="h-3 w-3" />
                                    : <Icon className="h-3 w-3" />}
                                {label}
                            </Button>
                        </React.Fragment>
                    ))}
                    <div className="flex-1" />
                    <Separator orientation="vertical" className="h-5 mx-0.5 bg-purple-50" />
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 gap-1.5 text-[10px] font-bold uppercase tracking-tight text-violet-600 hover:text-violet-900 hover:bg-violet-50 disabled:opacity-50 shrink-0"
                        disabled={loading !== null}
                        onClick={handlePlan}
                    >
                        {loading === 'Plan'
                            ? <Loader2 className="h-3 w-3 animate-spin" />
                            : <Wand2 className="h-3 w-3" />}
                        Plan
                    </Button>
                </div>
            </div>
        </BubbleMenu>
    );
}
