
import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewProps } from '@tiptap/react';
import React, { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { Loader2, Maximize2, Edit3, Check } from 'lucide-react';

// Initialize mermaid
mermaid.initialize({
    startOnLoad: false,
    theme: 'default',
    securityLevel: 'loose',
    fontFamily: 'inherit',
});

const DiagramComponent = (props: NodeViewProps) => {
    const { node, updateAttributes, selected } = props;
    const { code, title, caption } = node.attrs;
    const containerRef = useRef<HTMLDivElement>(null);
    const [svg, setSvg] = useState<string>('');
    const [error, setError] = useState<string | null>(null);
    const [isRendering, setIsRendering] = useState(false);
    const [editMode, setEditMode] = useState(false);
    const [localCode, setLocalCode] = useState(code);

    useEffect(() => {
        const renderDiagram = async () => {
            if (!code || !containerRef.current) return;

            setIsRendering(true);
            setError(null);

            try {
                const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`;
                // validate mermaid code first
                const isValid = await mermaid.parse(code);
                if (isValid) {
                    const { svg } = await mermaid.render(id, code);
                    setSvg(svg);
                }
            } catch (e: any) {
                console.error('Mermaid rendering failed:', e);
                setError(e.message || 'Failed to render diagram');
            } finally {
                setIsRendering(false);
            }
        };

        renderDiagram();
    }, [code]);

    const handleSaveEdit = () => {
        updateAttributes({ code: localCode });
        setEditMode(false);
    };

    return (
        <NodeViewWrapper className="my-8 diagram-container group relative">
            <div className={`
                p-6 border rounded-2xl bg-white shadow-xl shadow-slate-200/50 transition-all
                ${selected ? 'ring-2 ring-indigo-500 ring-offset-4' : 'hover:border-indigo-200'}
            `}>
                {title && (
                    <div className="text-center font-bold text-slate-800 mb-6 uppercase tracking-wider text-xs">
                        {title}
                    </div>
                )}

                <div className="relative min-h-[100px] flex items-center justify-center overflow-hidden">
                    {isRendering && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm z-10 gap-2">
                            <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Rendering Diagram...</span>
                        </div>
                    )}

                    {error ? (
                        <div className="p-4 bg-rose-50 border border-rose-100 rounded-xl text-rose-600 text-[11px] font-mono whitespace-pre-wrap flex flex-col gap-2 w-full">
                            <div className="font-bold flex items-center gap-2 uppercase tracking-widest">
                                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> Syntax Error
                            </div>
                            {error}
                        </div>
                    ) : (
                        <div
                            className="mermaid-svg max-w-full overflow-auto flex justify-center"
                            ref={containerRef}
                            dangerouslySetInnerHTML={{ __html: svg }}
                        />
                    )}

                    {/* Quick Edit Overlay */}
                    {selected && !editMode && (
                        <button
                            onClick={() => {
                                setLocalCode(code);
                                setEditMode(true);
                            }}
                            className="absolute bottom-0 right-0 p-2 bg-indigo-600 text-white rounded-lg shadow-lg hover:bg-indigo-700 transition-all transform translate-y-2 opacity-0 group-hover:opacity-100 group-hover:translate-y-0"
                        >
                            <Edit3 className="h-4 w-4" />
                        </button>
                    )}
                </div>

                {editMode && (
                    <div className="mt-6 p-4 bg-slate-50 rounded-xl border border-slate-200 animate-in zoom-in-95 duration-200">
                        <textarea
                            className="w-full h-40 p-4 font-mono text-[11px] bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={localCode}
                            onChange={(e) => setLocalCode(e.target.value)}
                            placeholder="graph TD\nA-->B"
                        />
                        <div className="flex justify-end gap-2 mt-3">
                            <button
                                onClick={() => setEditMode(false)}
                                className="px-3 py-1.5 text-[11px] font-bold text-slate-500 hover:text-slate-800"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleSaveEdit}
                                className="px-4 py-1.5 bg-indigo-600 text-white rounded-lg text-[11px] font-bold flex items-center gap-2 shadow-sm"
                            >
                                <Check className="h-3 w-3" /> Save Changes
                            </button>
                        </div>
                    </div>
                )}

                {caption && (
                    <div className="text-center text-[10px] italic text-slate-400 mt-4 font-medium tracking-tight">
                        {caption}
                    </div>
                )}
            </div>

            {/* Float menu for context awareness */}
            {selected && (
                <div className="absolute -top-10 left-1/2 -translate-x-1/2 flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-full shadow-2xl z-20 animate-in slide-in-from-bottom-2">
                    <div className="px-3 py-1 text-[9px] font-bold text-white uppercase tracking-widest border-r border-white/10">Diagram</div>
                    <button
                        onClick={() => updateAttributes({ title: prompt('Enter Title', title) || title })}
                        className="p-1 px-2.5 hover:bg-white/10 text-white rounded-full text-[9px] font-bold transition-colors"
                    >
                        Title
                    </button>
                    <button
                        onClick={() => updateAttributes({ caption: prompt('Enter Caption', caption) || caption })}
                        className="p-1 px-2.5 hover:bg-white/10 text-white rounded-full text-[9px] font-bold transition-colors"
                    >
                        Caption
                    </button>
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
                default: 'graph TD\n  Start --> Process\n  Process --> End',
            },
            title: {
                default: 'Flowchart',
            },
            caption: {
                default: '',
            },
            type: {
                default: 'mermaid',
            }
        };
    },

    parseHTML() {
        return [
            { tag: 'div[data-type="diagram"]' },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'diagram' })];
    },

    addNodeView() {
        return ReactNodeViewRenderer(DiagramComponent);
    },
});
