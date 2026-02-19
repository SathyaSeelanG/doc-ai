import { useEffect } from 'react';
import type { Editor } from '@tiptap/react';
import { useDocumentStore } from '@/stores/documentStore';

/**
 * Watches pendingEdit from the document store and applies the edit to the editor.
 *
 * Handles all EditInstruction action types:
 *   insert_element   — insert HTML content at cursor / into main-content
 *   replace_content  — replace document or targeted element
 *   update_style     — apply color, highlight, text-align styles
 *   generate_image   — insert an img element
 *   align_content    — set text alignment (previously unimplemented)
 *   delete_element   — remove a targeted node (previously unimplemented)
 */
export function useAIEdits(editor: Editor | null) {
    const { pendingEdit, clearPendingEdit, pushUndo } = useDocumentStore();

    useEffect(() => {
        if (!editor || !pendingEdit) return;

        try {
            // Snapshot for undo before applying
            pushUndo(editor.getJSON());

            const { action, target_element_id, changes } = pendingEdit;

            // ── insert_element / replace_content ────────────────────────────
            if (action === 'insert_element' || action === 'replace_content') {
                if (changes.content) {
                    let finalContent = changes.content;
                    if (typeof finalContent === 'string') {
                        try {
                            const parsed = JSON.parse(finalContent);
                            if (parsed && typeof parsed === 'object') {
                                finalContent = parsed;
                            }
                        } catch {
                            // Not JSON — treat as HTML
                        }
                    }

                    if (target_element_id === 'main-content') {
                        if (action === 'replace_content') {
                            editor.commands.setContent(finalContent);
                        } else {
                            editor.commands.insertContent(finalContent);
                        }
                    } else {
                        editor.commands.insertContent(finalContent);
                    }
                }
            }

            // ── update_style ─────────────────────────────────────────────────
            else if (action === 'update_style') {
                const styles = changes;

                if (target_element_id === 'main-content') {
                    editor.commands.selectAll();
                }

                if (styles.color) {
                    editor.chain().focus().setColor(styles.color).run();
                }
                if (styles.backgroundColor) {
                    editor.chain().focus().setHighlight({ color: styles.backgroundColor }).run();
                }
                if (styles.textAlign) {
                    editor.chain().focus().setTextAlign(styles.textAlign).run();
                }
                if (styles.fontSize) {
                    editor.chain().focus().setFontSize(styles.fontSize).run();
                }
            }

            // ── generate_image ───────────────────────────────────────────────
            else if (action === 'generate_image') {
                if (changes.image_url) {
                    editor.chain().focus().setImage({ src: changes.image_url }).run();
                }
            }

            // ── align_content (previously unimplemented) ─────────────────────
            else if (action === 'align_content') {
                const alignment = changes.alignment as 'left' | 'center' | 'right' | 'justify';
                if (alignment) {
                    if (target_element_id === 'main-content') {
                        editor.commands.selectAll();
                    }
                    editor.chain().focus().setTextAlign(alignment).run();
                }
            }

            // ── delete_element (previously unimplemented) ────────────────────
            else if (action === 'delete_element') {
                // Walk the doc tree to find a node whose id attribute matches target_element_id
                let targetPos = -1;
                let targetSize = 0;

                editor.state.doc.descendants((node, pos) => {
                    if (targetPos !== -1) return false; // already found

                    // Match by data-id attribute or node text content matching
                    const nodeId = node.attrs?.id || node.attrs?.['data-id'];
                    if (nodeId && nodeId === target_element_id) {
                        targetPos = pos;
                        targetSize = node.nodeSize;
                        return false;
                    }
                });

                if (targetPos !== -1) {
                    const tr = editor.state.tr.delete(targetPos, targetPos + targetSize);
                    editor.view.dispatch(tr);
                } else {
                    // Fallback: if no node matched by id, attempt to delete the selected node
                    const { $from } = editor.state.selection;
                    const depth = $from.depth;
                    if (depth > 0) {
                        const start = $from.before(depth);
                        const end = $from.after(depth);
                        const tr = editor.state.tr.delete(start, end);
                        editor.view.dispatch(tr);
                    }
                }
            }

        } catch (error) {
            console.error('Failed to apply AI edit:', error);
        } finally {
            clearPendingEdit();
        }
    }, [editor, pendingEdit, clearPendingEdit, pushUndo]);
}
