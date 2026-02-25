import { NodeViewWrapper, NodeViewContent, NodeViewProps } from '@tiptap/react';
import { useDocumentStore } from '@/stores/documentStore';
import React, { useState, useRef } from 'react';

export const PageNodeView = (props: NodeViewProps) => {
    const { node, updateAttributes, getPos, editor } = props;
    const { pageSettings } = useDocumentStore();

    // Local focus state to toggle between "View" (Rendered) and "Edit" (Template) modes
    const [focusedSection, setFocusedSection] = useState<'header' | 'footer' | null>(null);
    const headerInputRef = useRef<HTMLInputElement>(null);
    const footerInputRef = useRef<HTMLInputElement>(null);

    const header = node.attrs.header || '';
    const footer = node.attrs.footer || '';
    const contentAlign = (node.attrs.contentAlign || 'start') as 'start' | 'center';

    // Calculate dynamic page number
    const pageIndex = typeof getPos === 'function' ? editor.state.doc.resolve(getPos()).index(0) + 1 : 1;

    // Regex to match {page} or {{page}}
    const processText = (text: string) => text.replace(/{{page}}|{page}/g, pageIndex.toString());

    // Apply Page Settings — width/height come from CSS via data-page-size, only margins are inline
    const pageStyle: React.CSSProperties = {
        paddingTop: `${pageSettings.margins.top}mm`,
        paddingBottom: `${pageSettings.margins.bottom}mm`,
        paddingLeft: `${pageSettings.margins.left}mm`,
        paddingRight: `${pageSettings.margins.right}mm`,
    };

    // Dynamic Spacing - Use specific size if set, otherwise default to margin area
    const headerHeight = pageSettings.headerSize ? `${pageSettings.headerSize}mm` : `${pageSettings.margins.top}mm`;
    const footerHeight = pageSettings.footerSize ? `${pageSettings.footerSize}mm` : `${pageSettings.margins.bottom}mm`;

    return (
        <NodeViewWrapper
            className="page overflow-visible"
            data-type="page"
            data-page-size={pageSettings.size}
            style={pageStyle}
        >
            {/* Header - Absolute Positioned inside Top Margin */}
            <div
                className="absolute left-0 right-0 px-8 flex flex-col justify-end pb-2 group"
                style={{ top: 0, height: headerHeight }}
                onClick={() => headerInputRef.current?.focus()}
            >
                {/* Always-rendered input — no DOM swap means no focus-loss on click */}
                <input
                    ref={headerInputRef}
                    className="w-full text-center text-gray-400 placeholder-gray-300 border-none focus:ring-0 text-sm bg-transparent outline-none hover:bg-gray-50/50 print:hidden"
                    style={header && focusedSection !== 'header' ? { visibility: 'hidden', height: 0, padding: 0, margin: 0, pointerEvents: 'none' } : undefined}
                    placeholder="Add Header"
                    value={header}
                    onChange={(e) => updateAttributes({ header: e.target.value })}
                    onFocus={() => setFocusedSection('header')}
                    onBlur={() => setFocusedSection(null)}
                />
                {/* Rendered text — shown when there is a header and we are not editing */}
                {header && focusedSection !== 'header' && (
                    <div className="w-full text-center text-sm text-gray-500 cursor-text">
                        {processText(header)}
                    </div>
                )}
                <div className="hidden print:block w-full text-center text-sm text-gray-500 pointer-events-none absolute bottom-2 left-0">
                    {processText(header)}
                </div>
            </div>

            {/* Content Area - Fills the padded area; flex-center when contentAlign='center' */}
            <div className={`relative h-full${contentAlign === 'center' ? ' flex flex-col justify-center items-center' : ''}`}>
                <NodeViewContent className={`content${contentAlign === 'center' ? ' w-full' : ' h-full'}`} />
            </div>

            {/* Footer - Absolute Positioned inside Bottom Margin */}
            <div
                className="absolute left-0 right-0 px-8 flex flex-col justify-start pt-2 group"
                style={{ bottom: 0, height: footerHeight }}
                onClick={() => footerInputRef.current?.focus()}
            >
                {/* Always-rendered input — no DOM swap means no focus-loss on click */}
                <input
                    ref={footerInputRef}
                    className="w-full text-center text-gray-400 placeholder-gray-300 border-none focus:ring-0 text-sm bg-transparent outline-none hover:bg-gray-50/50 print:hidden"
                    style={footer && focusedSection !== 'footer' ? { visibility: 'hidden', height: 0, padding: 0, margin: 0, pointerEvents: 'none' } : undefined}
                    placeholder="Add Footer"
                    value={footer}
                    onChange={(e) => updateAttributes({ footer: e.target.value })}
                    onFocus={() => setFocusedSection('footer')}
                    onBlur={() => setFocusedSection(null)}
                />
                {/* Rendered text — shown when there is a footer and we are not editing */}
                {footer && focusedSection !== 'footer' && (
                    <div className="w-full text-center text-sm text-gray-500 cursor-text">
                        {processText(footer)}
                    </div>
                )}
                <div className="hidden print:block w-full text-center text-sm text-gray-500 pointer-events-none absolute top-2 left-0">
                    {processText(footer)}
                </div>
            </div>
            {/* Auto page number — bottom-right margin, outside content area */}
            <div
                className="absolute select-none pointer-events-none text-[10px] font-semibold text-slate-300 tabular-nums print:text-slate-500"
                style={{
                    right: `${Math.max(pageSettings.margins.right / 3, 5)}mm`,
                    bottom: `${Math.max(pageSettings.margins.bottom / 3, 5)}mm`,
                }}
                aria-hidden="true"
            >
                {pageIndex}
            </div>
        </NodeViewWrapper>
    );
};
