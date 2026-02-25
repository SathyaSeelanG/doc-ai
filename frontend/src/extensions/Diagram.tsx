import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewProps } from '@tiptap/react';
import React, { useState, useEffect, useRef } from 'react';
import mermaid from 'mermaid';
import { Settings2, Play, Code2, Sparkles, ChevronRight, Maximize2, CheckCircle2, AlertCircle, Trash2, Edit3, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

mermaid.initialize({
    startOnLoad: false,
    theme: 'neutral',
    securityLevel: 'loose',
    fontFamily: 'Inter, sans-serif',
});

const DiagramComponent = (props: NodeViewProps) => {
    const { node, updateAttributes, selected, deleteNode } = props;
    const { code, caption } = node.attrs;
    const [isEditing, setIsEditing] = useState(false);
    const [localCode, setLocalCode] = useState(code);
    const [svg, setSvg] = useState<string>('');
    const [error, setError] = useState<string | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const idRef = useRef(`mermaid-${Math.random().toString(36).substr(2, 9)}`);

    const renderDiagram = async (diagramCode: string) => {
        try {
            const { svg: renderedSvg } = await mermaid.render(idRef.current, diagramCode);
            setSvg(renderedSvg);
            setError(null);
        } catch (e: any) {
            console.error('Mermaid render error:', e);
            setError(e.message || 'Invalid Mermaid syntax');
        }
    };

    useEffect(() => {
        renderDiagram(code);
    }, [code]);

    const handleApply = () => {
        updateAttributes({ code: localCode });
        setIsEditing(false);
    };

    const PRESETS = [
        { name: 'Flowchart', code: 'graph TD\n  A[Start] --> B(Process)\n  B --> C{Decision}\n  C -- Yes --> D[Result]\n  C -- No --> E[End]' },
        { name: 'Sequence', code: 'sequenceDiagram\n  Alice->>John: Hello John, how are you?\n  John-->>Alice: Great!' },
        { name: 'Gantt', code: 'gantt\n  title A Gantt Diagram\n  section Section\n  A task :a1, 2024-01-01, 30d' },
        { name: 'Class', code: 'classDiagram\n  Class01 <|-- AveryLongClass : Cool' }
    ];

    return (
        <NodeViewWrapper className="block my-8 group/diagram">
            <div className={cn(
                "relative overflow-hidden rounded-3xl border transition-all duration-500",
                selected ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-2xl" : "border-slate-200 bg-white/50 hover:border-slate-300"
            )}>
                {/* Header/Controls */}
                <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 bg-slate-50/50 backdrop-blur-sm">
                    <div className="flex items-center gap-2">
                        <div className="h-2 w-2 rounded-full bg-indigo-500 animate-pulse" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-800">
                            Mermaid Narrative {caption ? `• ${caption}` : ''}
                        </span>
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover/diagram:opacity-100 transition-opacity">
                        <button
                            onClick={() => setIsEditing(!isEditing)}
                            className={cn(
                                "p-1.5 rounded-lg transition-colors",
                                isEditing ? "bg-indigo-600 text-white" : "hover:bg-slate-200 text-slate-500"
                            )}
                            title="Edit Code"
                        >
                            <Edit3 size={14} />
                        </button>
                        <button
                            onClick={() => deleteNode()}
                            className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-600 transition-colors"
                            title="Remove"
                        >
                            <Trash2 size={14} />
                        </button>
                    </div>
                </div>

                <div className="flex h-[400px]">
                    {/* Live Editor Sidebar */}
                    {isEditing && (
                        <div className="w-80 border-r border-slate-100 bg-slate-50 flex flex-col animate-in slide-in-from-left duration-300">
                            <div className="p-3 border-b border-slate-200/50 bg-white/50 backdrop-blur-sm flex items-center justify-between">
                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Logic Editor</span>
                                <div className="flex gap-1">
                                    <button
                                        onClick={() => renderDiagram(localCode)}
                                        className="p-1 px-2 rounded-md bg-indigo-50 text-indigo-600 text-[9px] font-black uppercase hover:bg-indigo-100 transition-colors"
                                    >
                                        Live Preview
                                    </button>
                                </div>
                            </div>
                            <textarea
                                value={localCode}
                                onChange={(e) => setLocalCode(e.target.value)}
                                className="flex-1 p-4 bg-transparent font-mono text-[11px] leading-relaxed focus:outline-none resize-none text-slate-700"
                                placeholder="graph TD..."
                                autoFocus
                            />
                            <div className="p-3 bg-white/50 border-t border-slate-100 space-y-2">
                                <div className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-2">Technical Presets</div>
                                <div className="grid grid-cols-2 gap-1.5">
                                    {PRESETS.map(p => (
                                        <button
                                            key={p.name}
                                            onClick={() => { setLocalCode(p.code); renderDiagram(p.code); }}
                                            className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[9px] font-bold text-slate-600 hover:border-indigo-300 hover:text-indigo-600 transition-all text-left truncate"
                                        >
                                            {p.name}
                                        </button>
                                    ))}
                                </div>
                                <button
                                    onClick={handleApply}
                                    className="w-full mt-4 py-2.5 rounded-xl bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest hover:bg-black transition-all shadow-lg active:scale-95 flex items-center justify-center gap-2"
                                >
                                    <CheckCircle2 size={12} className="text-emerald-400" />
                                    Validate & Commit
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Preview Area */}
                    <div className="flex-1 overflow-auto bg-white flex items-center justify-center p-8 relative">
                        {error ? (
                            <div className="flex flex-col items-center gap-3 text-rose-500 max-w-xs text-center">
                                <AlertCircle size={32} className="animate-pulse" />
                                <div className="text-[10px] font-black uppercase tracking-widest">Syntax Error Detected</div>
                                <div className="text-[11px] font-medium leading-relaxed bg-rose-50 p-3 rounded-xl border border-rose-100 w-full">
                                    {error}
                                </div>
                            </div>
                        ) : svg ? (
                            <div
                                className="w-full h-full flex items-center justify-center mermaid-render animate-in fade-in duration-500"
                                dangerouslySetInnerHTML={{ __html: svg }}
                            />
                        ) : (
                            <div className="flex flex-col items-center gap-3 text-slate-300">
                                <Loader2 size={32} className="animate-spin" />
                                <span className="text-[10px] font-black uppercase tracking-widest">Rendering Logic...</span>
                            </div>
                        )}

                        {/* Legend/Hint */}
                        {!isEditing && (
                            <div className="absolute bottom-4 right-4 px-3 py-1.5 rounded-full bg-slate-900/5 backdrop-blur-sm border border-slate-200 text-[9px] font-black text-slate-400 uppercase tracking-widest opacity-0 group-hover/diagram:opacity-100 transition-all transform translate-y-2 group-hover/diagram:translate-y-0">
                                Click to modify structure
                            </div>
                        )}
                    </div>
                </div>
            </div>
            {selected && (
                <div className="mt-2 text-center animate-in slide-in-from-top-1 duration-300">
                    <input
                        type="text"
                        value={caption}
                        onChange={(e) => updateAttributes({ caption: e.target.value })}
                        placeholder="Insert diagram caption..."
                        className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] bg-transparent text-center focus:outline-none w-full placeholder:opacity-50"
                    />
                </div>
            )}
        </NodeViewWrapper>
    );
};

export const Diagram = Node.create({
    name: 'diagram',
    group: 'block',
    atom: true,

    addAttributes() {
        return {
            code: {
                default: 'graph TD\n  A[Input] --> B{Process}\n  B --> C[Output]',
            },
            caption: {
                default: '',
            }
        };
    },

    parseHTML() {
        return [{ tag: 'div[data-type="diagram"]' }];
    },

    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'diagram' }), 0];
    },

    addNodeView() {
        return ReactNodeViewRenderer(DiagramComponent);
    },

    addCommands() {
        return {
            setDiagram: (options: { code?: string; caption?: string } = {}) => ({ commands }: { commands: any }) => {
                return commands.insertContent({
                    type: this.name,
                    attrs: options,
                });
            },
        } as any;
    },
});
