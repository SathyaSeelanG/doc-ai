/**
 * FloatingAIToolbar – appears above a text selection with quick AI actions.
 * Rendered inside the Tiptap BubbleMenu (position: selection).
 */
import { Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react';
import { Button } from './ui/button';
import { Separator } from './ui/separator';
import { Wand2, Scissors, Maximize2, Languages, HelpCircle, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { apiClient } from '../lib/api';
import { useDocumentStore } from '../stores/documentStore';

interface FloatingAIToolbarProps {
    editor: Editor;
}

const AI_ACTIONS = [
    { label: 'Improve',  icon: Wand2,      instruction: 'Improve the writing quality and clarity of the selected text. Make it more professional and engaging.' },
    { label: 'Shorten',  icon: Scissors,   instruction: 'Shorten the selected text while preserving all key meaning and information.' },
    { label: 'Expand',   icon: Maximize2,  instruction: 'Expand the selected text with more detail, examples and depth.' },
    { label: 'Translate', icon: Languages, instruction: 'Translate the selected text to formal English, keeping the original meaning intact.' },
    { label: 'Explain',  icon: HelpCircle, instruction: 'Rewrite the selected text as a simple, clear explanation suitable for a general audience.' },
] as const;

export function FloatingAIToolbar({ editor }: FloatingAIToolbarProps) {
    const [loading, setLoading] = useState<string | null>(null);
    const documentId = useDocumentStore((s) => s.documentId);

    const handleAction = async (label: string, instruction: string) => {
        if (!documentId) return;

        const { from, to } = editor.state.selection;
        const selectedText  = editor.state.doc.textBetween(from, to, ' ');
        if (!selectedText.trim()) return;

        setLoading(label);
        try {
            const html = editor.getHTML();
            // Wrap selected text in a span with a temporary id so the AI knows the target
            const wrappedHtml = html.replace(
                selectedText,
                `<span id="ai-float-target">${selectedText}</span>`,
            );

            const result = await apiClient.editDocument(
                documentId,
                wrappedHtml,
                `${instruction}\n\nFocus ONLY on the text inside <span id="ai-float-target">...</span>. Replace it with the improved version. Keep everything else unchanged.`,
                'groq',
            );

            if (result?.html) {
                editor.commands.setContent(result.html, false);
            }
        } catch (err) {
            console.error('FloatingAIToolbar action failed:', err);
        } finally {
            setLoading(null);
        }
    };

    return (
        <BubbleMenu
            editor={editor}
            tippyOptions={{ duration: 150, placement: 'top' }}
            shouldShow={({ editor: e, from, to }) => {
                // Only show when text is selected (not on images / node selections)
                return from !== to && e.isEditable;
            }}
        >
            <div className="flex items-center bg-popover border rounded-lg shadow-lg px-1.5 py-1 gap-0.5">
                {AI_ACTIONS.map(({ label, icon: Icon, instruction }, i) => (
                    <>
                        {i === 3 && <Separator key="sep" orientation="vertical" className="h-5 mx-0.5" />}
                        <Button
                            key={label}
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
                    </>
                ))}
            </div>
        </BubbleMenu>
    );
}
