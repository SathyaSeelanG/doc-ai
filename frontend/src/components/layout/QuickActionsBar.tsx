import { Wand2, FileText, Plus, List, FilePlus, SpellCheck } from 'lucide-react';
import React from 'react';

interface QuickAction {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    prompt: string;
}

export const QUICK_ACTIONS: QuickAction[] = [
    { label: 'Improve', icon: Wand2, prompt: 'Improve the writing quality and professional tone of the entire document.' },
    { label: 'Summarize', icon: FileText, prompt: 'Summarize the entire document into a concise executive summary.' },
    { label: 'Add Cover', icon: Plus, prompt: "Add a professional cover page at the very beginning with a centered title, subtitle, and today's date." },
    { label: 'Add TOC', icon: List, prompt: 'Generate a table of contents for this document and insert it as the second page.' },
    { label: 'Add Page', icon: FilePlus, prompt: 'Add a new blank page at the end of the document.' },
    { label: 'Grammar', icon: SpellCheck, prompt: 'Fix all grammar, spelling, and punctuation errors throughout the document.' },
];

interface QuickActionsBarProps {
    isLoading: boolean;
    onAction: (prompt: string) => void;
}

export function QuickActionsBar({ isLoading, onAction }: QuickActionsBarProps) {
    return (
        <div className="mb-2 flex flex-wrap gap-1 p-2 bg-slate-50 border border-slate-100 rounded-xl animate-in fade-in slide-in-from-bottom-1 duration-200">
            {QUICK_ACTIONS.map((action) => (
                <button
                    key={action.label}
                    disabled={isLoading}
                    onClick={() => onAction(action.prompt)}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border border-slate-200 bg-white hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                    <action.icon className="h-2.5 w-2.5" />
                    {action.label}
                </button>
            ))}
        </div>
    );
}
