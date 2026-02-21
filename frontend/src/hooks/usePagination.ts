import { useEffect, useRef, useState } from 'react';
import { Node as ProsemirrorNode } from '@tiptap/pm/model';
import type { Editor } from '@tiptap/react';
import { useEditorStore } from '@/stores/editorStore';

interface PaginationState {
    currentPage: number;
    totalPages: number;
    isPaginating: boolean;
}

/**
 * Manages automatic page splitting (overflow detection → split) and
 * tracks the current cursor page + total pages.
 *
 * Race-condition fix (Phase 3.2):
 *  - `isPaginatingRef` is a synchronous ref updated in the same tick as the
 *    transaction dispatch, preventing a second split from firing before React
 *    re-renders with the updated `isPaginating` state.
 *  - `splitDepthRef` counts cascading splits; after MAX_SPLIT_DEPTH consecutive
 *    splits the guard forces a reset so the editor can never deadlock.
 *  - Overflow detection now uses a `ResizeObserver` on the editor DOM instead
 *    of a blind 1200 ms polling timer — it fires only when layout actually
 *    changes, eliminating spurious checks on idle documents.
 */
export function usePagination(editor: Editor | null, documentJson: unknown): PaginationState {
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [isPaginating, setIsPaginating] = useState(false);

    // Synchronous flag — prevents a second split dispatching before React
    // commits the state update from the first one.
    const isPaginatingRef = useRef(false);
    // Cascading-split depth guard — resets when no overflow is found.
    const splitDepthRef = useRef(0);
    const MAX_SPLIT_DEPTH = 3;

    const setStoreCurrentPage = useEditorStore((s) => s.setCurrentPage);
    const setStoreTotalPages  = useEditorStore((s) => s.setTotalPages);

    // ── Page count + cursor page tracker ──────────────────────────────────────
    useEffect(() => {
        if (!editor) return;

        const updatePageCounts = () => {
            const newTotal = editor.state.doc.childCount;
            setTotalPages(newTotal);
            setStoreTotalPages(newTotal);

            const { from } = editor.state.selection;
            let calculatedPage = 1;
            let pos = 0;
            for (let i = 0; i < newTotal; i++) {
                const node = editor.state.doc.child(i);
                if (from >= pos && from <= pos + node.nodeSize) {
                    calculatedPage = i + 1;
                    break;
                }
                pos += node.nodeSize;
            }
            setCurrentPage(calculatedPage);
            setStoreCurrentPage(calculatedPage);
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
        if (!editor || !editor.view) return;

        const checkPagination = () => {
            // Block if a split is already in progress (synchronous ref check).
            if (isPaginatingRef.current) return;

            // Force-reset if the depth guard tripped — prevents deadlock.
            if (splitDepthRef.current >= MAX_SPLIT_DEPTH) {
                isPaginatingRef.current = false;
                setIsPaginating(false);
                splitDepthRef.current = 0;
                return;
            }

            const pageElements = editor.view.dom.querySelectorAll('.page');
            let overflowFound = false;

            pageElements.forEach((pageEl, pageIndex) => {
                if (overflowFound) return;

                if (pageEl.scrollHeight > pageEl.clientHeight - 10) {
                    overflowFound = true;

                    // Set BOTH the ref (synchronous) and state (for consumers).
                    isPaginatingRef.current = true;
                    setIsPaginating(true);
                    splitDepthRef.current++;

                    const contentDiv = pageEl.querySelector('.content');
                    if (!contentDiv) {
                        isPaginatingRef.current = false;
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
                                isPaginatingRef.current = false;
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
                                isPaginatingRef.current = false;
                                setIsPaginating(false);
                                return;
                            }

                            const slice = editor.state.doc.slice(splitFromPos, pageEndPos);
                            if (slice.size > 0) {
                                const tr = editor.state.tr;
                                tr.delete(splitFromPos, pageEndPos);
                                const newPage = editor.schema.nodes.page.create(
                                    (pageNode as ProsemirrorNode).attrs,
                                    slice.content,
                                );
                                tr.insert(splitFromPos + 1, newPage);
                                editor.view.dispatch(tr);
                            }
                        }
                    }

                    // Unlock after a short stabilisation delay.
                    setTimeout(() => {
                        isPaginatingRef.current = false;
                        setIsPaginating(false);
                    }, 300);
                }
            });

            // No overflow found — depth counter can be reset.
            if (!overflowFound) {
                splitDepthRef.current = 0;
            }
        };

        // ResizeObserver: fires only when the editor DOM actually changes size
        // (content added, image loaded, font swap, etc.) — no idle polling.
        const observer = new ResizeObserver(checkPagination);
        observer.observe(editor.view.dom);

        // One eager check in case content was already overflowing when the
        // effect mounted (e.g., after loading a document from the server).
        const initialTimer = setTimeout(checkPagination, 100);

        return () => {
            observer.disconnect();
            clearTimeout(initialTimer);
        };
    }, [editor, documentJson]);

    return { currentPage, totalPages, isPaginating };
}
