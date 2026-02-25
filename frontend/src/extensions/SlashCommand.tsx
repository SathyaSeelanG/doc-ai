import { Extension } from '@tiptap/core';
import Suggestion from '@tiptap/suggestion';
import { ReactRenderer } from '@tiptap/react';
import tippy from 'tippy.js';
import { SlashCommandList, SlashCommandItem } from '@/components/editor/SlashCommandList';
import { useEditorStore } from '@/stores/editorStore';
import {
    Heading1,
    Heading2,
    Heading3,
    List,
    ListOrdered,
    Image as ImageIcon,
    FileText,
    Table,
    Sparkles,
    Type,
    Columns,
    LayoutTemplate,
    Square,
    Circle,
    Triangle,
    BarChart,
    BarChart3,
    PieChart,
    LineChart,
    Workflow,
    Scissors,
    PenLine,
    Wand2,
    Search,
    ShieldCheck,
    Sigma
} from 'lucide-react';

const getSuggestionItems = ({ query }: { query: string }): SlashCommandItem[] => {
    const items: SlashCommandItem[] = [
        {
            title: '/write',
            description: 'Write or expand content',
            icon: <Sparkles size={14} />,
            command: ({ editor, range }) => {
                editor.chain().focus().deleteRange(range).run();
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/write ');
            },
        },
        {
            title: '/visuals',
            description: 'Generate visuals',
            icon: <ImageIcon size={14} />,
            command: ({ editor, range }) => {
                editor.chain().focus().deleteRange(range).run();
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/visuals ');
            },
        },
        {
            title: '/format',
            description: 'Apply formatting',
            icon: <Wand2 size={14} />,
            command: ({ editor, range }) => {
                editor.chain().focus().deleteRange(range).run();
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/format ');
            },
        },
        {
            title: '/research',
            description: 'Research and citations',
            icon: <Search size={14} />,
            command: ({ editor, range }) => {
                editor.chain().focus().deleteRange(range).run();
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/research ');
            },
        },
        {
            title: '/insights',
            description: 'Document analysis',
            icon: <BarChart size={14} />,
            command: ({ editor, range }) => {
                editor.chain().focus().deleteRange(range).run();
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/insights ');
            },
        },

        // Standard Tools
        {
            title: 'Heading 1',
            description: 'Big section heading.',
            icon: <Heading1 size={18} />,
            command: ({ editor, range }) => {
                (editor.chain().focus() as any).deleteRange(range).setNode('heading', { level: 1 }).run();
            },
        },
        {
            title: 'Heading 2',
            description: 'Medium section heading.',
            icon: <Heading2 size={18} />,
            command: ({ editor, range }) => {
                (editor.chain().focus() as any).deleteRange(range).setNode('heading', { level: 2 }).run();
            },
        },
        {
            title: 'Bullet List',
            description: 'Simple bulleted list.',
            icon: <List size={18} />,
            command: ({ editor, range }) => {
                (editor.chain().focus() as any).deleteRange(range).toggleBulletList().run();
            },
        },
        {
            title: 'Numbered List',
            description: 'List with numbering.',
            icon: <ListOrdered size={18} />,
            command: ({ editor, range }) => {
                (editor.chain().focus() as any).deleteRange(range).toggleOrderedList().run();
            },
        },
        {
            title: 'Table',
            description: 'Insert 3x3 table.',
            icon: <Table size={18} />,
            command: ({ editor, range }) => {
                (editor.chain().focus() as any).deleteRange(range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
            },
        },
        {
            title: '/table',
            description: 'AI-generated table',
            icon: <Table size={14} className="text-indigo-500" />,
            command: ({ editor, range }) => {
                editor.chain().focus().deleteRange(range).run();
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/table ');
            },
        },
        {
            title: '/chart',
            description: 'AI Bar/Pie/Line Chart',
            icon: <BarChart size={14} className="text-amber-500" />,
            command: ({ editor, range }) => {
                editor.chain().focus().deleteRange(range).run();
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/chart ');
            },
        },
        {
            title: '/diagram',
            description: 'AI Flowchart/UML/DFD',
            icon: <Workflow size={14} className="text-blue-500" />,
            command: ({ editor, range }) => {
                editor.chain().focus().deleteRange(range).run();
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/diagram ');
            },
        },
        {
            title: '/math',
            description: 'Insert TeX Equation',
            icon: <Sigma size={14} className="text-rose-500" />,
            command: ({ editor, range }) => {
                editor.chain().focus().deleteRange(range).run();
                (editor.chain().focus() as any).setMathematics({ tex: '' }).run();
            },
        },
        {
            title: '/bibliography',
            description: 'AI-generated references',
            icon: <FileText size={14} className="text-emerald-500" />,
            command: ({ editor, range }) => {
                editor.chain().focus().deleteRange(range).run();
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/research Add a technical bibliography relevant to this document in IEEE style.');
            },
        },
        {
            title: 'Diagram',
            description: 'Flowchart, Sequence, Gantt diagrams.',
            icon: <Workflow size={18} />,
            command: ({ editor, range }) => {
                (editor.chain().focus() as any).deleteRange(range).setDiagram().run();
            },
        },
        {
            title: 'Page Break',
            description: 'Insert page break.',
            icon: <Scissors size={18} />,
            command: ({ editor, range }) => {
                (editor.chain().focus() as any).deleteRange(range).setPageBreak().run();
            },
        },
    ];

    if (typeof query !== 'string' || query.length === 0) {
        return items;
    }

    // Flat search for query
    const flatResults: SlashCommandItem[] = [];
    const search = (list: SlashCommandItem[]) => {
        list.forEach(item => {
            if (item.title.toLowerCase().includes(query.toLowerCase())) {
                flatResults.push(item);
            }
            if (item.subItems) search(item.subItems);
        });
    };
    search(items);
    return flatResults.slice(0, 10);
};

export const SlashCommand = Extension.create({
    name: 'slashCommand',

    addOptions() {
        return {
            suggestion: {
                char: '/',
                command: ({ editor, range, props }: any) => {
                    props.command({ editor, range });
                },
            },
        };
    },

    addCommands() {
        return {
            openAIWriter: (action?: string) => () => {
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                if (action) setPendingSidebarInstruction(action);
                return true;
            },
            openAIFormatting: () => () => {
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/format ');
                return true;
            },
            openAIVisuals: () => () => {
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/visuals ');
                return true;
            },
            openAIAnalysis: () => () => {
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/insights ');
                return true;
            },
            openAIResearch: () => () => {
                const { setSidebarOpen, setPendingSidebarInstruction } = useEditorStore.getState();
                setSidebarOpen(true);
                setPendingSidebarInstruction('/research ');
                return true;
            },
        } as any;
    },

    addProseMirrorPlugins() {
        return [
            Suggestion({
                editor: this.editor,
                ...this.options.suggestion,
            }),
        ];
    },
});

export const suggestionOptions = {
    items: getSuggestionItems,
    render: () => {
        let component: any;
        let popup: any;

        return {
            onStart: (props: any) => {
                component = new ReactRenderer(SlashCommandList, {
                    props,
                    editor: props.editor,
                });

                if (!props.clientRect) {
                    return;
                }

                popup = tippy('body', {
                    getReferenceClientRect: props.clientRect,
                    appendTo: () => document.body,
                    content: component.element,
                    showOnCreate: true,
                    interactive: true,
                    trigger: 'manual',
                    placement: 'bottom-start',
                });
            },

            onUpdate(props: any) {
                component.updateProps(props);

                if (!props.clientRect) {
                    return;
                }

                popup[0].setProps({
                    getReferenceClientRect: props.clientRect,
                });
            },

            onKeyDown(props: any) {
                if (props.event.key === 'Escape') {
                    popup[0].hide();
                    return true;
                }

                return component.ref?.onKeyDown(props);
            },

            onExit() {
                popup[0].destroy();
                component.destroy();
            },
        };
    },
};
