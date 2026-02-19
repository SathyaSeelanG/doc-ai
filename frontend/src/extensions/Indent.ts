import { Extension } from '@tiptap/core';

export interface IndentOptions {
    types: string[];
    indentSize: number;
    maxIndent: number;
}

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        indent: {
            /**
             * Set the indent attribute
             */
            indent: () => ReturnType;
            /**
             * Unset the indent attribute
             */
            outdent: () => ReturnType;
        }
    }
}

export const Indent = Extension.create<IndentOptions>({
    name: 'indent',

    addOptions() {
        return {
            types: ['paragraph', 'heading', 'blockquote'],
            indentSize: 40,
            maxIndent: 200,
        };
    },

    addGlobalAttributes() {
        return [
            {
                types: this.options.types,
                attributes: {
                    indent: {
                        default: 0,
                        parseHTML: element => parseInt(element.style.marginLeft, 10) || 0,
                        renderHTML: attributes => {
                            if (!attributes.indent) {
                                return {};
                            }

                            return {
                                style: `margin-left: ${attributes.indent}px`,
                            };
                        },
                    },
                },
            },
        ];
    },

    addCommands() {
        return {
            indent: () => ({ tr, state, dispatch }) => {
                const { selection } = state;
                tr = tr.setSelection(selection);
                tr.setStoredMarks(state.tr.storedMarks);

                if (dispatch) {
                    state.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
                        if (this.options.types.includes(node.type.name)) {
                            const currentIndent = node.attrs.indent || 0;
                            const nextIndent = currentIndent + this.options.indentSize;
                            if (nextIndent <= this.options.maxIndent) {
                                tr.setNodeMarkup(pos, undefined, {
                                    ...node.attrs,
                                    indent: nextIndent,
                                });
                            }
                            return false;
                        }
                    });
                    dispatch(tr);
                }

                return true;
            },
            outdent: () => ({ tr, state, dispatch }) => {
                const { selection } = state;
                tr = tr.setSelection(selection);
                tr.setStoredMarks(state.tr.storedMarks);

                if (dispatch) {
                    state.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
                        if (this.options.types.includes(node.type.name)) {
                            const currentIndent = node.attrs.indent || 0;
                            const nextIndent = Math.max(0, currentIndent - this.options.indentSize);
                            tr.setNodeMarkup(pos, undefined, {
                                ...node.attrs,
                                indent: nextIndent,
                            });
                            return false;
                        }
                    });
                    dispatch(tr);
                }

                return true;
            },
        };
    },

    addKeyboardShortcuts() {
        return {
            Tab: () => this.editor.commands.indent(),
            'Shift-Tab': () => this.editor.commands.outdent(),
        };
    },
});
