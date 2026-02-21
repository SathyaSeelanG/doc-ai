/**
 * FloatingAIToolbar – appears above a text selection with quick AI actions.
 * Rendered inside the Tiptap BubbleMenu (position: selection).
 */
import { Editor } from '@tiptap/react';
import { BubbleMenu } from '@/components/editor/tiptap/BubbleMenu';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Wand2, Scissors, Maximize2, Languages, HelpCircle, Loader2 } from 'lucide-react';
import React, { useState } from 'react';
import { apiClient } from '@/lib/api';
import { useDocumentStore } from '@/stores/documentStore';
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
    const documentId = useDocumentStore((s) => s.documentId);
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

    const handleAction = async (label: string, instruction: string) => {
        if (!documentId) return;

        const { from, to } = editor.state.selection;
        if (from === to) return; // nothing selected

        // Get selected text content (plain text for the AI fragment path)
        const selectedText = editor.state.doc.textBetween(from, to, '\n');
        if (!selectedText.trim()) return;

        setLoading(label);
        try {
            // Use EDIT_SELECTION: prefix — backend routes this to the optimized
            // fragment edit path (no page-break logic, fast response).
            // Send just the selected text as the "html" so the AI focuses only on it.
            const result = await apiClient.editDocument(
                documentId,
                selectedText,
                `EDIT_SELECTION: ${instruction}`,
                'groq',
            );

            if (result?.html) {
                // Push undo snapshot before replacing
                useDocumentStore.getState().pushUndo(editor.getJSON());

                // Replace only the selected range with the AI result
                editor
                    .chain()
                    .focus()
                    .deleteRange({ from, to })
                    .insertContentAt(from, result.html, {
                        parseOptions: { preserveWhitespace: 'full' },
                    })
                    .run();

                toast.success(`${label} applied`);
            }
        } catch (err) {
            console.error('FloatingAIToolbar action failed:', err);
            toast.error('AI action failed — please try again');
        } finally {
            setLoading(null);
        }
    };

    return (
        <BubbleMenu
            editor={editor}
            pluginKey="aiFloatingToolbar"
            shouldShow={({ editor: e, from, to }) => {
                // Only show when text is selected (not on images / node selections)
                return from !== to && e.isEditable;
            }}
        >
            <div className="flex items-center bg-popover border rounded-lg shadow-lg px-1.5 py-1 gap-0.5">
                {AI_ACTIONS.map(({ label, icon: Icon, instruction }, i) => (
                    <React.Fragment key={label}>
                        {i === 3 && <Separator orientation="vertical" className="h-5 mx-0.5" />}
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 gap-1 text-xs text-purple-700 hover:text-purple-900 hover:bg-purple-50 disabled:opacity-50"
                            disabled={loading !== null}
                            onClick={() => handleAction(label, instruction)}
                            title={label}
                        >
                            {loading === label
                                ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                : <Icon className="h-3.5 w-3.5" />}
                            {label}
                        </Button>
                    </React.Fragment>
                ))}
                <Separator orientation="vertical" className="h-5 mx-0.5" />
                {/* Plan action is separate — opens PlannerSidebar */}
                <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 gap-1 text-xs text-violet-700 hover:text-violet-900 hover:bg-violet-50 disabled:opacity-50"
                    disabled={loading !== null}
                    onClick={handlePlan}
                    title="Decompose into a step-by-step plan"
                >
                    {loading === 'Plan'
                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : <Wand2 className="h-3.5 w-3.5" />}
                    Plan
                </Button>
            </div>
        </BubbleMenu>
    );
}
