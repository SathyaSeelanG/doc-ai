import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewProps } from '@tiptap/react';
import React, { useCallback, useRef, useState, useEffect } from 'react';
// Removed unused GripVertical

type ShapeType = 'rectangle' | 'circle' | 'triangle';

const ShapeComponent = (props: NodeViewProps) => {
    const { node, updateAttributes, selected } = props;
    const [isResizing, setIsResizing] = useState(false);

    // Local state for smooth resizing
    const [width, setWidth] = useState(parseInt(node.attrs.width) || 100);
    const [height, setHeight] = useState(parseInt(node.attrs.height) || 100);

    // Refs for drag calculations
    const startXRef = useRef(0);
    const startYRef = useRef(0);
    const startWidthRef = useRef(0);
    const startHeightRef = useRef(0);

    useEffect(() => {
        setWidth(parseInt(node.attrs.width) || 100);
        setHeight(parseInt(node.attrs.height) || 100);
    }, [node.attrs.width, node.attrs.height]);

    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsResizing(true);
        startXRef.current = e.clientX;
        startYRef.current = e.clientY;
        startWidthRef.current = width;
        startHeightRef.current = height;

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    }, [width, height]);

    const handleMouseMove = useCallback((e: MouseEvent) => {
        const dx = e.clientX - startXRef.current;
        const dy = e.clientY - startYRef.current;

        setWidth(Math.max(20, startWidthRef.current + dx));
        setHeight(Math.max(20, startHeightRef.current + dy));
    }, []);

    const handleMouseUp = useCallback(() => {
        setIsResizing(false);
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);

        updateAttributes({ width, height });
    }, [width, height, updateAttributes]);

    const renderShape = () => {
        const style = {
            fill: node.attrs.fill || '#e2e8f0', // slate-200
            stroke: node.attrs.stroke || '#64748b', // slate-500
            strokeWidth: 2,
        };

        switch (node.attrs.type) {
            case 'circle':
                return (
                    <ellipse
                        cx={width / 2}
                        cy={height / 2}
                        rx={(width - 4) / 2}
                        ry={(height - 4) / 2}
                        {...style}
                    />
                );
            case 'triangle':
                return (
                    <polygon
                        points={`${width / 2},2 ${width - 2},${height - 2} 2,${height - 2}`}
                        {...style}
                    />
                );
            case 'rectangle':
            default:
                return (
                    <rect
                        x="2"
                        y="2"
                        width={width - 4}
                        height={height - 4}
                        rx="4" // rounded corners
                        {...style}
                    />
                );
        }
    };

    return (
        <NodeViewWrapper className="inline-block relative group m-2 align-middle">
            <div
                className={`relative transition-all ${selected || isResizing ? 'ring-2 ring-primary ring-offset-2 rounded' : ''}`}
                style={{ width, height }}
            >
                <svg width={width} height={height} className="overflow-visible block">
                    {renderShape()}
                </svg>

                {/* Resize Handle (Bottom-Right) */}
                {(selected || isResizing) && (
                    <div
                        className="absolute -right-2 -bottom-2 w-4 h-4 bg-primary rounded-full cursor-se-resize flex items-center justify-center z-10 shadow-md hover:scale-125 transition-transform"
                        onMouseDown={handleMouseDown}
                    />
                )}
            </div>
            {selected && (
                <div className="absolute top-0 right-0 p-1 flex gap-1 -mt-8 bg-popover shadow border rounded">
                    {/* Simple color picker using updateAttributes */}
                    {['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#e2e8f0'].map(color => (
                        <div
                            key={color}
                            className="w-4 h-4 rounded-full cursor-pointer border hover:scale-110"
                            style={{ backgroundColor: color }}
                            onMouseDown={(e) => {
                                e.preventDefault(); // prevent losing focus
                                updateAttributes({ fill: color });
                            }}
                        />
                    ))}
                </div>
            )}
        </NodeViewWrapper>
    );
};

export const Shape = Node.create({
    name: 'shape',
    group: 'block',
    atom: true,

    addAttributes() {
        return {
            type: {
                default: 'rectangle',
            },
            width: {
                default: 100,
            },
            height: {
                default: 100,
            },
            fill: {
                default: '#e2e8f0',
            },
            stroke: {
                default: '#64748b',
            },
        };
    },

    parseHTML() {
        return [
            { tag: 'div[data-type="shape"]' },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'shape' })];
    },

    addNodeView() {
        return ReactNodeViewRenderer(ShapeComponent);
    },
});
