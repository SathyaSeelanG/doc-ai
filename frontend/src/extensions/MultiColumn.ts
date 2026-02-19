import { Node, mergeAttributes } from '@tiptap/core';

export const ColumnList = Node.create({
    name: 'columnList',
    group: 'block', // Changed from 'block list' to 'block' to avoid list specific behaviors if unnecessary
    content: 'column+', // Must contain one or more columns
    parseHTML() {
        return [
            { tag: 'div[data-type="column-list"]' },
            { tag: 'div.column-list' },
        ];
    },
    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'column-list', class: 'column-list' }), 0];
    },
});

export const Column = Node.create({
    name: 'column',
    content: 'block+', // Can contain any block content (paragraphs, headings, etc.)
    parseHTML() {
        return [
            { tag: 'div[data-type="column"]' },
            { tag: 'div.column' },
        ];
    },
    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'column', class: 'column' }), 0];
    },
});
