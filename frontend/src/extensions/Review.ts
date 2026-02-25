import { Mark, mergeAttributes } from '@tiptap/core'

export interface ReviewOptions {
    HTMLAttributes: Record<string, any>,
}

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        review: {
            /**
             * Set a review mark
             */
            setReview: () => ReturnType,
            /**
             * Toggle a review mark
             */
            toggleReview: () => ReturnType,
            /**
             * Unset a review mark
             */
            unsetReview: () => ReturnType,
        }
    }
}

export const Review = Mark.create<ReviewOptions>({
    name: 'review',

    addOptions() {
        return {
            HTMLAttributes: {
                class: 'ai-review-highlight',
            },
        }
    },

    addAttributes() {
        return {
            originalText: {
                default: null,
                parseHTML: element => element.getAttribute('data-original-text'),
                renderHTML: attributes => {
                    if (!attributes.originalText) {
                        return {}
                    }

                    return {
                        'data-original-text': attributes.originalText,
                    }
                },
            },
            id: {
                default: null,
                parseHTML: element => element.getAttribute('data-review-id'),
                renderHTML: attributes => {
                    if (!attributes.id) {
                        return {}
                    }

                    return {
                        'data-review-id': attributes.id,
                    }
                },
            }
        }
    },

    parseHTML() {
        return [
            {
                tag: 'span[data-review-id]',
            },
        ]
    },

    renderHTML({ HTMLAttributes }) {
        return ['span', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0]
    },

    addCommands() {
        return {
            setReview: () => ({ commands }) => {
                return commands.setMark(this.name)
            },
            toggleReview: () => ({ commands }) => {
                return commands.toggleMark(this.name)
            },
            unsetReview: () => ({ commands }) => {
                return commands.unsetMark(this.name)
            },
        }
    },
})
