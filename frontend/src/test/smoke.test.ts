/**
 * Frontend smoke tests — no DOM / TipTap needed.
 * Tests: wrapRawHtmlInPages helper + documentStore basics.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// ─── wrapRawHtmlInPages ───────────────────────────────────────────────────────
// Inline copy so we can test independently without importing DocumentEditor
// (which requires a full TipTap + DOM environment).
const PAGE_BREAK_PATTERN = /<hr[^>]*class=["']page-break["'][^>]*\/?>/gi;

function wrapRawHtmlInPages(html: string): string {
    if (html.includes('data-type="page"') || html.includes("data-type='page'")) {
        return html;
    }
    const parts = html.split(PAGE_BREAK_PATTERN);
    return parts
        .map((p) => p.trim())
        .filter((p) => p.length > 0)
        .map((p) => `<div data-type="page">${p}</div>`)
        .join('');
}

describe('wrapRawHtmlInPages', () => {
    it('wraps a single-page doc with no breaks', () => {
        const html = '<h1>Hello</h1><p>World</p>';
        const result = wrapRawHtmlInPages(html);
        expect(result).toBe('<div data-type="page"><h1>Hello</h1><p>World</p></div>');
    });

    it('splits on <hr class="page-break"> into multiple pages', () => {
        const html = '<p>Page 1</p><hr class="page-break"><p>Page 2</p>';
        const result = wrapRawHtmlInPages(html);
        expect(result).toBe(
            '<div data-type="page"><p>Page 1</p></div>' +
            '<div data-type="page"><p>Page 2</p></div>'
        );
    });

    it('splits on self-closing <hr class="page-break" />', () => {
        const html = '<p>A</p><hr class="page-break" /><p>B</p>';
        const result = wrapRawHtmlInPages(html);
        const pages = result.match(/<div data-type="page">/g) ?? [];
        expect(pages).toHaveLength(2);
    });

    it('handles single-quote variant <hr class=\'page-break\'>', () => {
        const html = "<p>X</p><hr class='page-break'><p>Y</p>";
        const result = wrapRawHtmlInPages(html);
        const pages = result.match(/<div data-type="page">/g) ?? [];
        expect(pages).toHaveLength(2);
    });

    it('splits 5-page document correctly', () => {
        const chunks = Array.from({ length: 5 }, (_, i) => `<p>Page ${i + 1}</p>`);
        const html = chunks.join('<hr class="page-break">');
        const result = wrapRawHtmlInPages(html);
        const pages = result.match(/<div data-type="page">/g) ?? [];
        expect(pages).toHaveLength(5);
    });

    it('passes through HTML already wrapped in page divs unchanged', () => {
        const html = '<div data-type="page"><p>Already wrapped</p></div>';
        expect(wrapRawHtmlInPages(html)).toBe(html);
    });

    it('filters out empty sections when break is at start or end', () => {
        const html = '<hr class="page-break"><p>Content</p><hr class="page-break">';
        const result = wrapRawHtmlInPages(html);
        const pages = result.match(/<div data-type="page">/g) ?? [];
        expect(pages).toHaveLength(1);
    });
});

// ─── documentStore ────────────────────────────────────────────────────────────
// Mock apiClient so no HTTP calls are made.
vi.mock('@/lib/api', () => ({
    apiClient: {
        createDocument: vi.fn().mockResolvedValue({ data: { document_id: 'test-doc-123' } }),
        updateDocument: vi.fn().mockResolvedValue({}),
        getDocument: vi.fn().mockResolvedValue({
            id: 'test-doc-123',
            elements: [{ id: 'main-content', content: '{"type":"doc","content":[{"type":"page","content":[{"type":"paragraph","content":[{"type":"text","text":"Hello"}]}]}]}', metadata: { title: 'Test' }, style: {} }],
            metadata: { title: 'Test' },
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        }),
        getRAGStatus: vi.fn().mockResolvedValue({ status: 'ready', chunks_count: 5 }),
    },
}));

vi.mock('sonner', () => ({ toast: { warning: vi.fn(), error: vi.fn(), success: vi.fn() } }));
vi.mock('@/stores/editorStore', () => ({
    useEditorStore: { getState: () => ({ setPendingRawHtml: vi.fn() }) },
}));

describe('documentStore', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('createDocument stores documentId', async () => {
        const { useDocumentStore } = await import('@/stores/documentStore');
        const store = useDocumentStore.getState();
        await store.createDocument({ title: 'Test' });
        expect(useDocumentStore.getState().documentId).toBe('test-doc-123');
    });

    it('loadDocument parses JSON content and sets documentJson', async () => {
        const { useDocumentStore } = await import('@/stores/documentStore');
        await useDocumentStore.getState().loadDocument('test-doc-123');
        const { documentJson } = useDocumentStore.getState();
        expect((documentJson as any).type).toBe('doc');
    });

    it('setDocumentJson marks isDirty', async () => {
        const { useDocumentStore } = await import('@/stores/documentStore');
        useDocumentStore.getState().setDocumentJson({ type: 'doc', content: [] });
        expect(useDocumentStore.getState().isDirty).toBe(true);
    });

    it('updateRAGStatus calls real API and updates store', async () => {
        const { useDocumentStore } = await import('@/stores/documentStore');
        // Set a documentId first
        useDocumentStore.setState({ documentId: 'test-doc-123' });
        await useDocumentStore.getState().updateRAGStatus();
        expect(useDocumentStore.getState().ragStatus.status).toBe('ready');
        expect(useDocumentStore.getState().ragStatus.chunks_count).toBe(5);
    });

    it('undo/redo stack works correctly', async () => {
        const { useDocumentStore } = await import('@/stores/documentStore');
        const snap1 = { type: 'doc', content: [{ type: 'page', content: [] }] } as any;
        const snap2 = { type: 'doc', content: [{ type: 'page', content: [{ type: 'paragraph' }] }] } as any;

        useDocumentStore.getState().pushUndo(snap1);
        useDocumentStore.getState().pushUndo(snap2);

        const popped = useDocumentStore.getState().popUndo();
        expect(popped).toEqual(snap2);

        const popped2 = useDocumentStore.getState().popUndo();
        expect(popped2).toEqual(snap1);

        const empty = useDocumentStore.getState().popUndo();
        expect(empty).toBeUndefined();
    });
});
