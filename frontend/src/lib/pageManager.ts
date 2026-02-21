/**
 * PageManager — pure ProseMirror page operations extracted from AISidebar.
 *
 * All methods:
 *  - validate bounds and guard against invalid states
 *  - push an undo snapshot before mutating
 *  - execute a ProseMirror transaction (no React re-render side effects)
 */

import type { Editor } from '@tiptap/react';
import { toast } from 'sonner';
import { useDocumentStore } from '@/stores/documentStore';
import type { PageOperation } from '@/lib/types';

// ── Internal helpers ──────────────────────────────────────────────────────────

function pushUndo(editor: Editor) {
    useDocumentStore.getState().pushUndo(editor.getJSON());
}

function newEmptyPage(editor: Editor) {
    const { schema } = editor.state;
    const pageType = schema.nodes.page;
    const paraType = schema.nodes.paragraph;
    return pageType.create({}, paraType.create());
}

// ── Public API ────────────────────────────────────────────────────────────────

export const PageManager = {
    /** Returns the total number of page nodes in the document. */
    getPageCount(editor: Editor): number {
        return editor.state.doc.childCount;
    },

    /** Returns the 0-based index of the page containing the current cursor. */
    getCurrentPageIndex(editor: Editor): number {
        const { from } = editor.state.selection;
        let pos = 0;
        for (let i = 0; i < editor.state.doc.childCount; i++) {
            const node = editor.state.doc.child(i);
            if (from >= pos && from <= pos + node.nodeSize) return i;
            pos += node.nodeSize;
        }
        return 0;
    },

    /** Append `count` blank pages at the end of the document. */
    addPages(editor: Editor, count: number): void {
        pushUndo(editor);
        const { tr, doc } = editor.state;
        let insertPos = doc.content.size;
        for (let i = 0; i < count; i++) {
            const page = newEmptyPage(editor);
            tr.insert(insertPos, page);
            insertPos += page.nodeSize;
        }
        editor.view.dispatch(tr);
    },

    /**
     * Delete the page at `pageIndex` (0-based).
     * Refuses with a toast if it is the only page.
     */
    deletePage(editor: Editor, pageIndex: number): void {
        const total = PageManager.getPageCount(editor);
        if (total <= 1) {
            toast.error('Cannot delete the only page');
            return;
        }
        const clamped = Math.max(0, Math.min(pageIndex, total - 1));
        pushUndo(editor);
        const { tr, doc, schema } = editor.state;
        const pageType = schema.nodes.page;
        let idx = 0;
        doc.forEach((node, offset) => {
            if (node.type === pageType && idx++ === clamped) {
                tr.delete(offset, offset + node.nodeSize);
            }
        });
        editor.view.dispatch(tr);
    },

    /**
     * Insert a blank page after `afterIndex` (0-based).
     * `afterIndex = -1` inserts before all existing pages.
     */
    insertPage(editor: Editor, afterIndex: number): void {
        const total = PageManager.getPageCount(editor);
        const clamped = Math.max(-1, Math.min(afterIndex, total - 1));
        pushUndo(editor);
        const { tr, doc, schema } = editor.state;
        const pageType = schema.nodes.page;
        let insertPos = doc.content.size;
        let idx = 0;
        doc.forEach((node, offset) => {
            if (node.type === pageType) {
                if (idx === clamped) insertPos = offset + node.nodeSize;
                idx++;
            }
        });
        tr.insert(insertPos, newEmptyPage(editor));
        editor.view.dispatch(tr);
    },

    /**
     * Move the page at `fromIndex` (0-based) to `toIndex` (0-based).
     * Preserves all node attributes (header/footer settings, etc.).
     */
    movePage(editor: Editor, fromIndex: number, toIndex: number): void {
        const total = PageManager.getPageCount(editor);
        if (total < 2) return;
        const from = Math.max(0, Math.min(fromIndex, total - 1));
        const to   = Math.max(0, Math.min(toIndex,   total - 1));
        if (from === to) return;
        pushUndo(editor);
        const json = editor.getJSON();
        const content = json.content ? [...json.content] : [];
        // Swap preserving full node objects (attrs, marks, etc.)
        const tmp      = { ...content[from] };
        content[from]  = { ...content[to] };
        content[to]    = tmp;
        editor.commands.setContent({ ...json, content });
    },
};

// ── PageOperation dispatcher ──────────────────────────────────────────────────

/**
 * Execute a `PageOperation` returned by the LLM smart-edit endpoint.
 * This is the single entry point used by AISidebar.
 */
export function executePageOperation(
    op: PageOperation,
    editor: Editor,
    totalPages: number,
): void {
    const { schema } = editor.state;
    const pageType = schema.nodes.page;
    if (!pageType) {
        console.error('executePageOperation: page node type not found in schema');
        return;
    }

    switch (op.action) {
        case 'add_pages':
            PageManager.addPages(editor, op.count ?? 1);
            break;

        case 'delete_page': {
            // 1-based → 0-based, clamped
            const pageNumber = Math.max(1, Math.min(op.page_number ?? 1, totalPages));
            PageManager.deletePage(editor, pageNumber - 1);
            break;
        }

        case 'insert_page': {
            // after_page is 1-based; convert to 0-based afterIndex
            const afterPage = Math.max(0, Math.min(op.after_page ?? 1, totalPages));
            PageManager.insertPage(editor, afterPage - 1);
            break;
        }

        case 'move_page':
            PageManager.movePage(
                editor,
                (op.from_page ?? 1) - 1,
                (op.to_page   ?? 2) - 1,
            );
            break;

        default:
            console.warn('executePageOperation: unknown action', op.action);
    }
}
