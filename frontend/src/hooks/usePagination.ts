import { useEffect, useState } from 'react';
import { Node as ProsemirrorNode } from '@tiptap/pm/model';
import type { Editor } from '@tiptap/react';

interface PaginationState {
    currentPage: number;
    totalPages: number;
    isPaginating: boolean;
}

/**
 * Manages automatic page splitting (overflow detection → split) and
 * tracks the current cursor page + total pages.
 *
 * Extracted from DocumentEditor.tsx to keep the main component lean.
 * Logic is intentionally unchanged — only the housing is different.
 */
export function usePagination(editor: Editor | null, documentJson: unknown): PaginationState {
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [isPaginating, setIsPaginating] = useState(false);

    // ── Page count + cursor page tracker ──────────────────────────────────────
    useEffect(() => {
        if (!editor) return;

        const updatePageCounts = () => {
            setTotalPages(editor.state.doc.childCount);

            const count = editor.state.doc.childCount;
            const { from } = editor.state.selection;
            let calculatedPage = 1;

            let pos = 0;
            for (let i = 0; i < count; i++) {
                const node = editor.state.doc.child(i);
                const nodeSize = node.nodeSize;
                if (from >= pos && from <= pos + nodeSize) {
                    calculatedPage = i + 1;
                    break;
                }
                pos += nodeSize;
            }
            setCurrentPage(calculatedPage);
        };

        editor.on('selectionUpdate', updatePageCounts);
        editor.on('update', updatePageCounts);
        updatePageCounts();

        return () => {
            editor.off('selectionUpdate', updatePageCounts);
            editor.off('update', updatePageCounts);
        };
    }, [editor]);

    // ── Overflow detection + page splitting ───────────────────────────────────
    useEffect(() => {
        if (!editor || !editor.view || isPaginating) return;

        const checkPagination = () => {
            const pageElements = editor.view.dom.querySelectorAll('.page');
            let overflowFound = false;

            pageElements.forEach((pageEl, pageIndex) => {
                if (overflowFound) return;

                if (pageEl.scrollHeight > pageEl.clientHeight + 2) {
                    overflowFound = true;
                    setIsPaginating(true);

                    const contentDiv = pageEl.querySelector('.content');
                    if (!contentDiv) {
                        setIsPaginating(false);
                        return;
                    }

                    const children = Array.from(contentDiv.children);
                    let splitDOMElement: Element | null = null;

                    const pageRect = pageEl.getBoundingClientRect();
                    const maxBottom = pageRect.bottom - 20;

                    for (let i = 0; i < children.length; i++) {
                        const childRect = children[i].getBoundingClientRect();
                        if (childRect.bottom > maxBottom) {
                            splitDOMElement = children[i];
                            break;
                        }
                    }

                    if (splitDOMElement) {
                        const pos = editor.view.posAtDOM(splitDOMElement, 0);
                        if (pos > -1) {
                            const resolvedPos = editor.state.doc.resolve(pos);
                            const nodePos = resolvedPos.before(resolvedPos.depth);

                            let pageStartPos = 0;
                            let pageNode: ProsemirrorNode | null = null;
                            editor.state.doc.forEach((node, offset) => {
                                if (node === editor.state.doc.child(pageIndex)) {
                                    pageStartPos = offset;
                                    pageNode = node;
                                }
                            });

                            if (!pageNode) {
                                setIsPaginating(false);
                                return;
                            }

                            let splitFromPos = nodePos;

                            if (nodePos <= pageStartPos) {
                                const lastChild = (pageNode as ProsemirrorNode).lastChild;
                                if (lastChild) {
                                    splitFromPos =
                                        pageStartPos +
                                        (pageNode as ProsemirrorNode).nodeSize -
                                        1 -
                                        lastChild.nodeSize;
                                }
                            }

                            const pageEndPos =
                                pageStartPos + (pageNode as ProsemirrorNode).nodeSize - 1;

                            if (splitFromPos >= pageEndPos) {
                                setIsPaginating(false);
                                return;
                            }

                            const slice = editor.state.doc.slice(splitFromPos, pageEndPos);
                            if (slice.size > 0) {
                                const tr = editor.state.tr;
                                tr.delete(splitFromPos, pageEndPos);

                                const insertionPos = splitFromPos + 1;
                                const newPage = editor.schema.nodes.page.create(
                                    (pageNode as ProsemirrorNode).attrs,
                                    slice.content,
                                );
                                tr.insert(insertionPos, newPage);
                                editor.view.dispatch(tr);
                            }
                        }
                    }
                }
            });

            setTimeout(() => setIsPaginating(false), 300);
        };

        const timer = setTimeout(checkPagination, 1200);
        return () => clearTimeout(timer);
    }, [editor, documentJson, isPaginating]);

    return { currentPage, totalPages, isPaginating };
}
