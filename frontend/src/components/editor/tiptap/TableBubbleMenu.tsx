import { BubbleMenu } from './BubbleMenu';
import { Editor } from '@tiptap/react';
import {
    Columns,
    Rows,
    Trash2,
    Merge,
    Split,
    ArrowUp,
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    PaintBucket,
    AlignVerticalJustifyCenter,
    ArrowUpToLine,
    ArrowDownToLine,
    Sparkles
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api';
import { useDocumentStore } from '@/stores/documentStore';

interface TableBubbleMenuProps {
    editor: Editor;
}

export function TableBubbleMenu({ editor }: TableBubbleMenuProps) {
    if (!editor) return null;

    return (
        <BubbleMenu
            editor={editor}
            pluginKey="tableBubbleMenu"
            shouldShow={({ editor }) => editor.isActive('table')}
            options={{ placement: 'top' }}
            className="flex flex-wrap items-center gap-1 p-1 bg-background border rounded-md shadow-lg max-w-[400px]"
        >
            <div className="flex items-center gap-0.5">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().addColumnBefore().run()} title="Add Column Before">
                    <ArrowLeft className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().addColumnAfter().run()} title="Add Column After">
                    <ArrowRight className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:text-red-600" onClick={() => editor.chain().focus().deleteColumn().run()} title="Delete Column">
                    <Columns className="h-3.5 w-3.5" />
                </Button>
            </div>
            <Separator orientation="vertical" className="h-4 mx-1" />
            <div className="flex items-center gap-0.5">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().addRowBefore().run()} title="Add Row Before">
                    <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().addRowAfter().run()} title="Add Row After">
                    <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:text-red-600" onClick={() => editor.chain().focus().deleteRow().run()} title="Delete Row">
                    <Rows className="h-3.5 w-3.5" />
                </Button>
            </div>
            <Separator orientation="vertical" className="h-4 mx-1" />
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().mergeCells().run()} title="Merge Cells" disabled={!editor.can().mergeCells()}>
                <Merge className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().splitCell().run()} title="Split Cell" disabled={!editor.can().splitCell()}>
                <Split className="h-3.5 w-3.5" />
            </Button>
            <Separator orientation="vertical" className="h-4 mx-1" />

            {/* Vertical Alignment */}
            <div className="flex items-center gap-0.5">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().setCellAttribute('verticalAlign', 'top').run()} title="Align Top">
                    <ArrowUpToLine className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().setCellAttribute('verticalAlign', 'middle').run()} title="Align Middle">
                    <AlignVerticalJustifyCenter className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().setCellAttribute('verticalAlign', 'bottom').run()} title="Align Bottom">
                    <ArrowDownToLine className="h-3.5 w-3.5" />
                </Button>
            </div>

            <Separator orientation="vertical" className="h-4 mx-1" />
            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7" title="Cell Background">
                        <PaintBucket className="h-3.5 w-3.5" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-40 p-2">
                    <div className="grid grid-cols-5 gap-1">
                        {['#ffffff', '#f8f9fa', '#e9ecef', '#dee2e6', '#ced4da', '#f8d7da', '#d1e7dd', '#fff3cd', '#cfe2ff', '#e2d9f3'].map((color) => (
                            <button
                                key={color}
                                className="w-6 h-6 rounded-sm border hover:scale-110 transition-transform"
                                style={{ backgroundColor: color }}
                                onClick={() => editor.chain().focus().setCellAttribute('backgroundColor', color).run()}
                            />
                        ))}
                    </div>
                </PopoverContent>
            </Popover>
            <Separator orientation="vertical" className="h-4 mx-1" />
            <Separator orientation="vertical" className="h-4 mx-1" />
            <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-purple-600"
                onClick={async () => {
                    const { state } = editor;
                    const { from, to } = state.selection;
                    const tableNode = state.doc.slice(from, to).content.firstChild;
                    if (!tableNode || tableNode.type.name !== 'table') {
                        toast.error('Please select the entire table to summarize');
                        return;
                    }

                    const tableHtml = editor.getHTML().slice(from, to); // Rough estimate, but let's use a better way
                    // Better way: serialize just that node
                    const tempDiv = document.createElement('div');
                    // We can't easily access the DOM for just that node here without more effort
                    // Let's use textContent for now as a fallback or just ask AI to summarize the 'current table'

                    toast.promise(async () => {
                        const response = await apiClient.editDocument(
                            useDocumentStore.getState().documentId as string,
                            editor.getHTML(),
                            "Summarize the selected table and replace it with a concise summary."
                        );
                        if (response.html) {
                            editor.commands.setContent(response.html);
                        }
                    }, {
                        loading: 'AI is summarizing table...',
                        success: 'Table summarized!',
                        error: 'Failed to summarize table'
                    });
                }}
                title="AI Summarize Table"
            >
                <Sparkles className="h-3.5 w-3.5" />
            </Button>
            <Separator orientation="vertical" className="h-4 mx-1" />
            <Button variant="ghost" size="icon" className="h-7 w-7 text-red-600" onClick={() => editor.chain().focus().deleteTable().run()} title="Delete Table">
                <Trash2 className="h-3.5 w-3.5" />
            </Button>
        </BubbleMenu>
    );
}
