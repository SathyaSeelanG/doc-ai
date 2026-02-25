import React, { useMemo } from 'react';
import { Editor } from '@tiptap/react';
import { BubbleMenu } from '@/components/editor/tiptap/BubbleMenu';
import { Button } from '@/components/ui/button';
import { Check, X, RotateCcw, HelpCircle } from 'lucide-react';
import { toast } from 'sonner';

interface ReviewFloatingToolbarProps {
    editor: Editor;
}

export function ReviewFloatingToolbar({ editor }: ReviewFloatingToolbarProps) {
    const shouldShow = ({ editor }: { editor: Editor }) => {
        return editor.isActive('review');
    };

    const handleAccept = () => {
        editor.chain().focus().unsetReview().run();
        toast.success('AI change accepted', {
            icon: <Check className="h-4 w-4 text-emerald-500" />,
            duration: 2000,
        });
    };

    const handleReject = () => {
        // documentStore.pushUndo was called before the AI edit, so TipTap's
        // built-in undo restores the exact pre-edit state cleanly.
        editor.commands.undo();
        toast.error('AI change rejected', {
            icon: <X className="h-4 w-4 text-rose-500" />,
            duration: 2000,
        });
    };

    const originalText = editor.getAttributes('review').originalText;

    return (
        <BubbleMenu
            editor={editor}
            pluginKey="reviewFloatingToolbar"
            shouldShow={shouldShow}
            options={{
                placement: 'top',
            }}
        >
            <div className="flex flex-col bg-white border border-indigo-100 rounded-xl shadow-[0_10px_30px_rgba(99,102,241,0.15)] overflow-hidden min-w-[200px] animate-in slide-in-from-bottom-2 duration-300">
                <div className="px-3 py-2 bg-indigo-50/50 border-b border-indigo-100 flex items-center justify-between">
                    <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Check className="h-3 w-3" /> AI Suggestion
                    </span>
                    {originalText && (
                        <button
                            className="text-[9px] text-indigo-400 hover:text-indigo-600 transition-colors"
                            onClick={() => toast.info(`Original: "${originalText.substring(0, 50)}${originalText.length > 50 ? '...' : ''}"`)}
                        >
                            <HelpCircle className="h-3 w-3" />
                        </button>
                    )}
                </div>

                <div className="flex p-1 gap-1">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleAccept}
                        className="flex-1 h-9 gap-2 text-[11px] font-bold text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg group"
                    >
                        <Check className="h-3.5 w-3.5 group-hover:scale-125 transition-transform" />
                        Accept
                    </Button>
                    <div className="w-px h-6 bg-slate-100 self-center" />
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleReject}
                        className="flex-1 h-9 gap-2 text-[11px] font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg group"
                    >
                        <X className="h-3.5 w-3.5 group-hover:scale-125 transition-transform" />
                        Revert
                    </Button>
                </div>
            </div>
        </BubbleMenu>
    );
}
