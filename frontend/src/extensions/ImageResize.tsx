import { NodeViewWrapper, NodeViewProps, ReactNodeViewRenderer } from '@tiptap/react';
import Image from '@tiptap/extension-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GripVertical, Crop, Check, X, RotateCw, Palette, AlignLeft, AlignCenter, AlignRight, WrapText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api';

const ImageNodeView = (props: NodeViewProps) => {
    const { node, updateAttributes, selected } = props;
    const [isResizing, setIsResizing] = useState(false);
    const [isCropping, setIsCropping] = useState(false);
    const [width, setWidth] = useState(node.attrs.width || '100%');
    const resizeRef = useRef<HTMLDivElement>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    const startXRef = useRef(0);
    const startWidthRef = useRef(0);

    useEffect(() => {
        setWidth(node.attrs.width || '100%');
    }, [node.attrs.width]);

    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsResizing(true);
        startXRef.current = e.clientX;

        const currentWidth = resizeRef.current?.parentElement?.offsetWidth || 0;
        const attrWidth = parseInt(String(width).replace('px', ''), 10);
        startWidthRef.current = isNaN(attrWidth) ? currentWidth : attrWidth;

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    }, [width]);

    const handleMouseMove = useCallback((e: MouseEvent) => {
        if (!startWidthRef.current) return;

        const diff = e.clientX - startXRef.current;
        const newWidth = Math.max(50, startWidthRef.current + diff);

        setWidth(`${newWidth}px`);
    }, []);

    const handleMouseUp = useCallback(() => {
        setIsResizing(false);
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);

        updateAttributes({ width: width });
    }, [width, updateAttributes]);

    const handleCrop = async () => {
        if (!imgRef.current) return;

        const img = imgRef.current;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const cropWidth = img.naturalWidth * 0.8;
        const cropHeight = img.naturalHeight * 0.8;
        const startX = img.naturalWidth * 0.1;
        const startY = img.naturalHeight * 0.1;

        canvas.width = cropWidth;
        canvas.height = cropHeight;
        ctx.drawImage(img, startX, startY, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);

        canvas.toBlob(async (blob) => {
            if (blob) {
                const file = new File([blob], 'cropped.png', { type: 'image/png' });
                try {
                    const url = await apiClient.uploadImage(file);
                    updateAttributes({ src: url });
                    setIsCropping(false);
                } catch (e) {
                    console.error('Failed to upload cropped image:', e);
                }
            }
        }, 'image/png');
    };

    const align = node.attrs.align || 'left';
    const float = node.attrs.float || 'none';

    return (
        <NodeViewWrapper
            className={`image-view relative group mb-4 ${float !== 'none' ? 'inline-block' : 'block'}`}
            style={{
                textAlign: align as any,
                float: float as any,
                marginRight: float === 'left' ? '1rem' : '0',
                marginLeft: float === 'right' ? '1rem' : '0',
            }}
        >
            <div
                ref={resizeRef}
                className={`relative inline-block border-2 transition-all ${selected || isResizing || isCropping ? 'border-primary ring-2 ring-primary ring-offset-2' : 'border-transparent'}`}
            >
                <img
                    ref={imgRef}
                    src={node.attrs.src}
                    alt={node.attrs.alt}
                    title={node.attrs.title}
                    style={{
                        width: isResizing ? width : (node.attrs.width || 'auto'),
                        maxWidth: '100%',
                        height: 'auto',
                        display: 'block',
                        filter: node.attrs.filter || 'none',
                        transform: `rotate(${node.attrs.rotate || 0}deg)`
                    }}
                    className="rounded-md"
                />

                {/* Controls Overlay */}
                {(selected || isResizing || isCropping) && !isResizing && (
                    <div className="absolute top-2 right-2 flex flex-col gap-1 bg-background/90 backdrop-blur p-1 rounded-md shadow-lg border animate-in fade-in slide-in-from-top-1 z-20">
                        <div className="flex gap-1 border-b pb-1 mb-1">
                            <Button
                                variant={align === 'left' ? 'secondary' : 'ghost'}
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => updateAttributes({ align: 'left', float: 'none' })}
                                title="Align Left"
                            >
                                <AlignLeft className="h-4 w-4" />
                            </Button>
                            <Button
                                variant={align === 'center' ? 'secondary' : 'ghost'}
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => updateAttributes({ align: 'center', float: 'none' })}
                                title="Align Center"
                            >
                                <AlignCenter className="h-4 w-4" />
                            </Button>
                            <Button
                                variant={align === 'right' ? 'secondary' : 'ghost'}
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => updateAttributes({ align: 'right', float: 'none' })}
                                title="Align Right"
                            >
                                <AlignRight className="h-4 w-4" />
                            </Button>
                        </div>
                        <div className="flex gap-1 border-b pb-1 mb-1">
                            <Button
                                variant={float === 'left' ? 'secondary' : 'ghost'}
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => updateAttributes({ float: 'left', align: 'left' })}
                                title="Wrap Left"
                            >
                                <WrapText className="h-4 w-4 scale-x-[-1]" />
                            </Button>
                            <Button
                                variant={float === 'right' ? 'secondary' : 'ghost'}
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => updateAttributes({ float: 'right', align: 'right' })}
                                title="Wrap Right"
                            >
                                <WrapText className="h-4 w-4" />
                            </Button>
                            <Button
                                variant={float === 'none' ? 'secondary' : 'ghost'}
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => updateAttributes({ float: 'none' })}
                                title="No Wrap"
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                        <div className="flex gap-1">
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => setIsCropping(!isCropping)}
                                title="Crop Image"
                            >
                                <Crop className="h-4 w-4" />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => updateAttributes({ rotate: (node.attrs.rotate || 0) + 90 })}
                                title="Rotate"
                            >
                                <RotateCw className="h-4 w-4" />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => {
                                    const filter = node.attrs.filter === 'grayscale(100%)' ? 'none' : 'grayscale(100%)';
                                    updateAttributes({ filter });
                                }}
                                title="Grayscale Toggle"
                            >
                                <Palette className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                )}

                {isCropping && (
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center gap-4 z-30">
                        <Button variant="default" size="sm" onClick={handleCrop}>
                            <Check className="mr-2 h-4 w-4" /> Apply Center Crop
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => setIsCropping(false)}>
                            <X className="mr-2 h-4 w-4" /> Cancel
                        </Button>
                    </div>
                )}

                {/* Resize Handle */}
                {(selected || isResizing) && !isCropping && (
                    <div
                        className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-4 h-8 bg-primary text-primary-foreground rounded cursor-col-resize flex items-center justify-center z-10 hover:scale-110 transition-transform shadow-md"
                        onMouseDown={handleMouseDown}
                    >
                        <GripVertical className="w-3 h-3" />
                    </div>
                )}
            </div>
        </NodeViewWrapper>
    );
};

export const ImageResize = Image.extend({
    addAttributes() {
        return {
            ...this.parent?.(),
            width: {
                default: '100%',
                parseHTML: element => element.getAttribute('width') || element.style.width,
                renderHTML: attributes => {
                    return { width: attributes.width };
                },
            },
            align: {
                default: 'left',
                parseHTML: element => element.style.textAlign || 'left',
                renderHTML: attributes => {
                    return { style: `text-align: ${attributes.align}` };
                }
            },
            float: {
                default: 'none',
                parseHTML: element => element.style.float || 'none',
                renderHTML: attributes => {
                    return { style: `float: ${attributes.float}` };
                }
            },
            rotate: {
                default: 0,
            },
            filter: {
                default: 'none',
            },
        };
    },
    addNodeView() {
        return ReactNodeViewRenderer(ImageNodeView);
    },
});
