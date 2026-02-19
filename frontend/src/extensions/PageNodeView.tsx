import { NodeViewWrapper, NodeViewContent, NodeViewProps } from '@tiptap/react';
import { useDocumentStore } from '@/stores/documentStore';
import React, { useState } from 'react';

export const PageNodeView = (props: NodeViewProps) => {
    const { node, updateAttributes, getPos, editor } = props;
    const { pageSettings } = useDocumentStore();

    // Local focus state to toggle between "View" (Rendered) and "Edit" (Template) modes
    const [focusedSection, setFocusedSection] = useState<'header' | 'footer' | null>(null);

    const header = node.attrs.header || '';
    const footer = node.attrs.footer || '';

    // Calculate dynamic page number
    const pageIndex = typeof getPos === 'function' ? editor.state.doc.resolve(getPos()).index(0) + 1 : 1;

    // Regex to match {page} or {{page}}
    const processText = (text: string) => text.replace(/{{page}}|{page}/g, pageIndex.toString());

    // Apply Page Settings
    const pageStyle: React.CSSProperties = {
        paddingTop: `${pageSettings.margins.top}mm`,
        paddingBottom: `${pageSettings.margins.bottom}mm`,
        paddingLeft: `${pageSettings.margins.left}mm`,
        paddingRight: `${pageSettings.margins.right}mm`,
    };

    if (pageSettings.size === 'letter') {
        pageStyle.width = '215.9mm';
        pageStyle.height = '279.4mm';
        pageStyle.minHeight = '279.4mm';
    }

    // Dynamic Spacing - Use specific size if set, otherwise default to margin area
    const headerHeight = pageSettings.headerSize ? `${pageSettings.headerSize}mm` : `${pageSettings.margins.top}mm`;
    const footerHeight = pageSettings.footerSize ? `${pageSettings.footerSize}mm` : `${pageSettings.margins.bottom}mm`;

    return (
        <NodeViewWrapper className="page" data-type="page" style={pageStyle}>
            {/* Header - Absolute Positioned inside Top Margin */}
            <div
                className="absolute left-0 right-0 px-8 flex flex-col justify-end pb-2 group"
                style={{
                    top: 0,
                    height: headerHeight,
                }}
            >
                {/* Header Input */}
                {(focusedSection === 'header' || !header) ? (
                    <input
                        className="w-full text-center text-gray-400 placeholder-gray-300 border-none focus:ring-0 text-sm bg-transparent outline-none hover:bg-gray-50/50 print:hidden"
                        placeholder="Add Header"
                        value={header}
                        onChange={(e) => updateAttributes({ header: e.target.value })}
                        onFocus={() => setFocusedSection('header')}
                        onBlur={() => setFocusedSection(null)}
                    />
                ) : (
                    <div
                        className="w-full text-center text-sm text-gray-500 cursor-text print:block"
                        onClick={() => setFocusedSection('header')}
                    >
                        {processText(header)}
                    </div>
                )}
                <div className="hidden print:block w-full text-center text-sm text-gray-500 pointer-events-none absolute bottom-2 left-0">
                    {processText(header)}
                </div>
            </div>

            {/* Content Area - Fills the padded area */}
            <div className="relative h-full">
                <NodeViewContent className="content h-full" />
            </div>

            {/* Footer - Absolute Positioned inside Bottom Margin */}
            <div
                className="absolute left-0 right-0 px-8 flex flex-col justify-start pt-2 group"
                style={{
                    bottom: 0,
                    height: footerHeight,
                }}
            >
                {/* Footer Input */}
                {(focusedSection === 'footer' || !footer) ? (
                    <input
                        className="w-full text-center text-gray-400 placeholder-gray-300 border-none focus:ring-0 text-sm bg-transparent outline-none hover:bg-gray-50/50 print:hidden"
                        placeholder="Add Footer"
                        value={footer}
                        onChange={(e) => updateAttributes({ footer: e.target.value })}
                        onFocus={() => setFocusedSection('footer')}
                        onBlur={() => setFocusedSection(null)}
                    />
                ) : (
                    <div
                        className="w-full text-center text-sm text-gray-500 cursor-text print:block"
                        onClick={() => setFocusedSection('footer')}
                    >
                        {processText(footer)}
                    </div>
                )}

                <div className="hidden print:block w-full text-center text-sm text-gray-500 pointer-events-none absolute top-2 left-0">
                    {processText(footer)}
                </div>
            </div>
        </NodeViewWrapper>
    );
};
