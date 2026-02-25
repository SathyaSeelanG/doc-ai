/**
 * FloatingAIToolbar – appears above a text selection with quick AI actions.
 * Rendered inside the Tiptap BubbleMenu (position: selection).
 */
import { Editor } from '@tiptap/react';
import { BubbleMenu } from '@/components/editor/tiptap/BubbleMenu';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Wand2, Scissors, Maximize2, Languages, HelpCircle, Bot, User, Copy, Undo2, ChevronUp, StopCircle, ArrowRight, Sparkles, Loader2, Send } from 'lucide-react';
import React, { useState, useRef } from 'react';
import { apiClient } from '@/lib/api';
import { useDocumentStore } from '@/stores/documentStore';
import { useEditorStore } from '@/stores/editorStore';
import { usePlannerStore } from '@/stores/plannerStore';
import { toast } from 'sonner';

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

export function FloatingAIToolbar({ editor }: FloatingAIToolbarProps) {
    const [loading, setLoading] = useState<string | null>(null);
    const [customPrompt, setCustomPrompt] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);
    const documentId = useDocumentStore((s) => s.documentId);
    const { totalPages, currentPage } = useEditorStore();
    const { startPlanning, setPlan } = usePlannerStore();

    const handlePlan = async () => {
        try {
            setLoading('Plan');
            const { from, to } = editor.state.selection;
            const text = editor.state.doc.textBetween(from, to, ' ');
            if (!text.trim()) return;

            startPlanning();
            const plan = await apiClient.createPlan(text);
            const planGoal = plan.goal || text;
            const stepsWithStatus = (plan.steps || []).map(s => ({
                ...s,
                status: 'pending' as const,
            }));
            setPlan(planGoal, stepsWithStatus);
        } catch (err) {
            console.error('Planning failed:', err);
            toast.error('Planning failed — please try again');
        } finally {
            setLoading(null);
        }
    };

    const handleCustomPrompt = async () => {
        if (!documentId || !customPrompt.trim()) return;

        const { from, to } = editor.state.selection;
        if (from === to) return;

        const selectedText = editor.state.doc.textBetween(from, to, '\n');
        setLoading('custom');
        try {
            const currentHtml = editor.getHTML();
            // Use smartEditDocument to get the most intelligent response
            const response = await apiClient.smartEditDocument(
                documentId,
                currentHtml,
                customPrompt,
                'groq',
                [], // empty history for now
                { selectionText: selectedText, cursorPage: currentPage, totalPages: totalPages }
            );

            if (response.action_type === 'html_update' && response.html) {
                useDocumentStore.getState().pushUndo(editor.getJSON());

                // If the response is the full document, we need to extract the relevant change
                // or just replace the selection if it looks like a fragment.
                // For now, if we sent selectionText, smart_edit usually returns the fragment or updated doc.
                // The backend smart_edit_document logic for fragments is slightly different than edit_document.
                // Let's fallback to editDocument if smartEdit returns full doc to keep it simple and safe for selection.

                editor
                    .chain()
                    .focus()
                    .deleteRange({ from, to })
                    .insertContentAt(from, response.html)
                    .run();

                toast.success('AI update applied');
                setCustomPrompt('');
            } else if (response.action_type === 'answer') {
                toast.info(response.answer || response.message);
            }
        } catch (err) {
            console.error('Custom prompt failed:', err);
            toast.error('AI failed to process prompt');
        } finally {
            setLoading(null);
        }
    };

    const handleAction = async (label: string, instruction: string) => {
        if (!documentId) return;
        const { from, to } = editor.state.selection;
        if (from === to) return;

        const selectedText = editor.state.doc.textBetween(from, to, '\n');
        setLoading(label);

        try {
            const response = await apiClient.smartEditDocument(
                documentId,
                editor.getHTML(),
                instruction,
                'groq',
                [],
                { selectionText: selectedText, cursorPage: currentPage, totalPages: totalPages }
            );

            if (response.action_type === 'html_update' && response.html) {
                useDocumentStore.getState().pushUndo(editor.getJSON());

                // When using selection, we often want to replace exactly that selection
                // Tiptap's insertContent usually handles HTML fragments well
                editor.chain().focus().insertContent(response.html).run();
                toast.success(`Applied: ${label}`);
            }
        } catch (err) {
            console.error(`${label} action failed:`, err);
            toast.error(`Failed to ${label.toLowerCase()}`);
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
                            disabled={!customPrompt.trim() || loading !== null}
                            className="absolute right-1.5 h-7 w-7 rounded-lg flex items-center justify-center bg-gradient-to-br from-purple-500 to-indigo-600 text-white hover:from-purple-600 hover:to-indigo-700 disabled:opacity-20 transition-all shadow-md active:scale-90"
                        >
                            {loading === 'custom' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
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
                                className="h-7 px-2 gap-1.5 text-[10px] font-bold uppercase tracking-tight text-purple-600 hover:text-purple-900 hover:bg-purple-50 disabled:opacity-50 shrink-0"
                                disabled={loading !== null}
                                onClick={() => handleAction(label, instruction)}
                            >
                                {loading === label
                                    ? <Loader2 className="h-3 w-3 animate-spin" />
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
