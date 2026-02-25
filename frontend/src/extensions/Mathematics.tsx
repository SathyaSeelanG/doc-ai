import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewProps, NodeViewWrapper } from '@tiptap/react';
import React, { useState, useEffect, useRef } from 'react';
import katex from 'katex';
import { Sigma, Edit3, Check, X, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

const PRESETS = [
    { label: 'Fraction', tex: '\\frac{a}{b}', icon: '÷' },
    { label: 'Sqrt', tex: '\\sqrt{x}', icon: '√' },
    { label: 'Sum', tex: '\\sum_{i=1}^{n}', icon: 'Σ' },
    { label: 'Integral', tex: '\\int_{a}^{b}', icon: '∫' },
    { label: 'Limit', tex: '\\lim_{x \\to \\infty}', icon: '→' },
    { label: 'Alpha', tex: '\\alpha', icon: 'α' },
    { label: 'Beta', tex: '\\beta', icon: 'β' },
    { label: 'Gamma', tex: '\\gamma', icon: 'γ' },
    { label: 'Pi', tex: '\\pi', icon: 'π' },
    { label: 'Delta', tex: '\\Delta', icon: 'Δ' },
];

const MathComponent = ({ node, updateAttributes }: NodeViewProps) => {
    const [isEditing, setIsEditing] = useState(!node.attrs.tex);
    const [tex, setTex] = useState(node.attrs.tex || '');
    const [html, setHtml] = useState('');
    const [error, setError] = useState<string | null>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        try {
            const rendered = katex.renderToString(tex || '\\text{Enter Equation}', {
                throwOnError: false,
                displayMode: true,
            });
            setHtml(rendered);
            setError(null);
        } catch (err: any) {
            setError(err.message);
        }
    }, [tex]);

    useEffect(() => {
        if (isEditing && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isEditing]);

    const handleSave = () => {
        updateAttributes({ tex });
        setIsEditing(false);
    };

    const handleCancel = () => {
        setTex(node.attrs.tex || '');
        setIsEditing(false);
    };

    const insertPreset = (presetTex: string) => {
        if (!inputRef.current) return;
        const start = inputRef.current.selectionStart;
        const end = inputRef.current.selectionEnd;
        const newTex = tex.substring(0, start) + presetTex + tex.substring(end);
        setTex(newTex);
        // Focus back
        setTimeout(() => {
            if (inputRef.current) {
                inputRef.current.focus();
                const newPos = start + presetTex.length;
                inputRef.current.setSelectionRange(newPos, newPos);
            }
        }, 0);
    };

    return (
        <NodeViewWrapper className="math-node group my-8 relative">
            <div className={cn(
                "rounded-2xl border transition-all duration-500 bg-white overflow-hidden shadow-sm",
                isEditing ? "border-indigo-500 shadow-2xl shadow-indigo-500/10 ring-1 ring-indigo-500/20" : "border-slate-100 group-hover:border-indigo-100 group-hover:shadow-lg"
            )}>
                {!isEditing && (
                    <div className="flex justify-between items-center px-4 py-2 bg-slate-50/50 border-b border-transparent group-hover:border-slate-100 transition-all">
                        <div className="flex items-center gap-2">
                            <Sigma size={12} className="text-indigo-500" />
                            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">Scientific Asset</span>
                        </div>
                        <button
                            onClick={() => setIsEditing(true)}
                            className="opacity-0 group-hover:opacity-100 p-1.5 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-all text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 shadow-sm"
                        >
                            <Edit3 size={10} />
                            Modify TeX
                        </button>
                    </div>
                )}

                <div className="flex">
                    {/* Main Content */}
                    <div className="flex-1 p-6">
                        {isEditing ? (
                            <div className="space-y-4">
                                <textarea
                                    ref={inputRef}
                                    value={tex}
                                    onChange={(e) => setTex(e.target.value)}
                                    placeholder="Enter LaTeX (e.g. E = mc^2)"
                                    className="w-full min-h-[120px] p-4 text-sm font-mono bg-slate-900 text-indigo-100 rounded-xl border-none focus:ring-0 resize-none selection:bg-indigo-500/40 shadow-inner leading-relaxed"
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSave();
                                        if (e.key === 'Escape') handleCancel();
                                    }}
                                />
                                <div className="flex items-center justify-between pt-2">
                                    <div className="flex items-center gap-3">
                                        <kbd className="px-1.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-[9px] font-black text-slate-500 shadow-sm">CTRL+ENTER</kbd>
                                        <span className="text-[9px] text-slate-400 font-bold tracking-widest uppercase">Quick Commit</span>
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={handleCancel}
                                            className="p-2 px-4 rounded-xl text-slate-400 hover:text-slate-600 transition-all text-[10px] font-black uppercase tracking-widest"
                                        >
                                            Discard
                                        </button>
                                        <button
                                            onClick={handleSave}
                                            className="p-2 px-6 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 shadow-xl shadow-indigo-600/20 transition-all text-[10px] font-black uppercase tracking-widest flex items-center gap-2"
                                        >
                                            <Check size={14} />
                                            Apply Equation
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center py-4 overflow-x-auto min-h-[80px] bg-white rounded-xl">
                                <div
                                    className="katex-display m-0 scale-110"
                                    dangerouslySetInnerHTML={{ __html: html }}
                                />
                                {error && (
                                    <div className="mt-4 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-500 text-[10px] font-bold border border-rose-100 animate-in slide-in-from-top-1">
                                        SYNTAX ERROR: {error}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Presets Sidebar */}
                    {isEditing && (
                        <div className="w-48 bg-slate-50 border-l border-slate-100 p-4 space-y-4 shadow-inner overflow-y-auto max-h-[250px] scrollbar-thin">
                            <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-2">
                                <Sparkles size={10} className="text-indigo-400" />
                                Presets
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                {PRESETS.map((p) => (
                                    <button
                                        key={p.label}
                                        onClick={() => insertPreset(p.tex)}
                                        className="p-2 bg-white border border-slate-200 rounded-lg hover:border-indigo-300 hover:shadow-sm transition-all text-center flex flex-col items-center gap-1 group/btn"
                                        title={p.label}
                                    >
                                        <span className="text-lg font-serif text-slate-500 group-hover/btn:text-indigo-600 transition-colors">{p.icon}</span>
                                        <span className="text-[8px] font-bold text-slate-400 uppercase tracking-tighter truncate w-full">{p.label}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </NodeViewWrapper>
    );
};

export const Mathematics = Node.create({
    name: 'mathematics',
    group: 'block',
    atom: true,

    addAttributes() {
        return {
            tex: {
                default: '',
            },
        };
    },

    parseHTML() {
        return [
            {
                tag: 'div[data-type="mathematics"]',
                getAttrs: (element) => ({
                    tex: (element as HTMLElement).getAttribute('data-tex'),
                }),
            },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return [
            'div',
            mergeAttributes(HTMLAttributes, { 'data-type': 'mathematics' }),
        ];
    },

    addNodeView() {
        return ReactNodeViewRenderer(MathComponent);
    },

    addCommands() {
        return {
            setMathematics: (attributes) => ({ commands }) => {
                return commands.insertContent({
                    type: this.name,
                    attrs: attributes,
                });
            },
        } as any;
    },
});
