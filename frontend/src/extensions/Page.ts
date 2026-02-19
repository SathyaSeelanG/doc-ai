import { Node, mergeAttributes } from '@tiptap/core'

export const Page = Node.create({
    name: 'page',
    content: 'block+',
    group: 'page-root', // changed from 'block' to prevent nesting inside itself (since content is block+)
    selectable: true,
    draggable: false,

    parseHTML() {
        return [
            { tag: 'div[data-type="page"]' },
            { tag: 'div.page' }
        ]
    },

    addAttributes() {
        return {
            header: {
                default: '',
                parseHTML: element => element.getAttribute('data-header'),
                renderHTML: attributes => {
                    return {
                        'data-header': attributes.header,
                    }
                },
            },
            footer: {
                default: '',
                parseHTML: element => element.getAttribute('data-footer'),
                renderHTML: attributes => {
                    return {
                        'data-footer': attributes.footer,
                    }
                },
            },
        }
    },

    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { class: 'page', 'data-type': 'page' }), 0]
    },
})
