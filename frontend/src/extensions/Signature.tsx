import { NodeViewWrapper, NodeViewProps, ReactNodeViewRenderer } from '@tiptap/react';
import { Node, mergeAttributes } from '@tiptap/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Check, X, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';

const SignatureComponent = (props: NodeViewProps) => {
    const { node, updateAttributes, selected } = props;
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [hasSignature, setHasSignature] = useState(!!node.attrs.src);

    useEffect(() => {
        if (node.attrs.src && canvasRef.current) {
            const canvas = canvasRef.current;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                const img = new Image();
                img.onload = () => {
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0);
                };
                img.src = node.attrs.src;
            }
        }
    }, [node.attrs.src]);

    const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
        setIsDrawing(true);
        draw(e);
    };

    const stopDrawing = () => {
        setIsDrawing(false);
        if (canvasRef.current) {
            const dataUrl = canvasRef.current.toDataURL();
            updateAttributes({ src: dataUrl });
            setHasSignature(true);
        }
    };

    const draw = (e: React.MouseEvent | React.TouchEvent) => {
        if (!isDrawing || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const rect = canvas.getBoundingClientRect();
        let x, y;

        if ('clientX' in e) {
            x = e.clientX - rect.left;
            y = e.clientY - rect.top;
        } else {
            x = e.touches[0].clientX - rect.left;
            y = e.touches[0].clientY - rect.top;
        }

        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#000';

        if (!isDrawing) {
            ctx.beginPath();
            ctx.moveTo(x, y);
        } else {
            ctx.lineTo(x, y);
            ctx.stroke();
        }
    };

    const clear = () => {
        if (canvasRef.current) {
            const ctx = canvasRef.current.getContext('2d');
            ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
            updateAttributes({ src: null });
            setHasSignature(false);
        }
    };

    return (
        <NodeViewWrapper className="signature-node inline-block">
            <div className={`relative border-2 rounded-md ${selected ? 'border-primary' : 'border-dashed border-muted-foreground/30'} bg-white p-2`} style={{ width: '300px' }}>
                <canvas
                    ref={canvasRef}
                    width={300}
                    height={100}
                    className="cursor-crosshair touch-none"
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                />
                {!hasSignature && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-muted-foreground/50 text-xs">
                        <Pencil className="w-3 h-3 mr-1" /> Sign here
                    </div>
                )}
                <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button variant="ghost" size="icon" className="h-6 w-6 bg-white/80 shadow-sm" onClick={clear}>
                        <Eraser className="h-3 w-3" />
                    </Button>
                </div>
                <div className="mt-1 border-t pt-1 flex justify-between items-center text-[10px] text-muted-foreground uppercase tracking-widest">
                    <span>Signature</span>
                    {hasSignature && <Check className="w-3 h-3 text-green-500" />}
                </div>
            </div>
        </NodeViewWrapper>
    );
};

export const Signature = Node.create({
    name: 'signature',
    group: 'inline',
    inline: true,
    selectable: true,
    draggable: true,

    addAttributes() {
        return {
            src: {
                default: null,
            },
        };
    },

    parseHTML() {
        return [
            {
                tag: 'img[data-type="signature"]',
            },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return ['img', mergeAttributes(HTMLAttributes, { 'data-type': 'signature', style: 'max-width: 300px; border-bottom: 1px solid black;' })];
    },

    addNodeView() {
        return ReactNodeViewRenderer(SignatureComponent);
    },

    addCommands() {
        return {
            setSignature: () => ({ commands }) => {
                return commands.insertContent({ type: this.name });
            },
        } as any;
    },
});
