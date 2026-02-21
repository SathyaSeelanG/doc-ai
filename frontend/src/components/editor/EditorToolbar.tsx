import { Editor } from '@tiptap/react';
import {
    Bold, Italic, Underline as UnderlineIcon, Strikethrough,
    AlignLeft, AlignCenter, AlignRight, AlignJustify,
    List, ListOrdered, ListTodo,
    Image as ImageIcon, Table, Highlighter,
    Baseline, Code, Search, Indent, Outdent,
    RemoveFormatting, Minus, Quote, Code2, MousePointer2, Smile,
    Sigma, PenLine, Share2, History, Download, MoreHorizontal, Link, Unlink2,
    ChevronDown, Settings, Printer, Superscript, Subscript,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Toggle } from '@/components/ui/toggle';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useState, useRef } from 'react';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api';
import { API_BASE_URL } from '@/lib/types';
import { cn } from '@/lib/utils';

interface EditorToolbarProps {
    editor: Editor;
    onFindToggle?: () => void;
    onAIToggle?: () => void;
    onPageSetup?: () => void;
    onExport?: () => void;
    onShare?: () => void;
    onHistory?: () => void;
}

const fontFamilies = [
    'Inter', 'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Courier New',
    'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Poppins', 'Merriweather',
    'Playfair Display', 'Source Sans Pro', 'Nunito', 'Lora',
];

const fontSizes = ['10', '11', '12', '13', '14', '15', '16', '18', '20', '22', '24', '28', '32', '36', '40', '48'];

// Preset color palettes
const TEXT_COLORS = [
    '#000000', '#374151', '#6B7280', '#EF4444', '#F97316',
    '#EAB308', '#22C55E', '#3B82F6', '#8B5CF6', '#EC4899',
    '#FFFFFF', '#F3F4F6', '#D1D5DB', '#B91C1C', '#C2410C',
    '#A16207', '#15803D', '#1D4ED8', '#6D28D9', '#BE185D',
];

const HIGHLIGHT_COLORS = [
    '#FEF08A', '#BBF7D0', '#BAE6FD', '#E9D5FF', '#FED7AA',
    '#FECACA', '#D1FAE5', '#DBEAFE', '#FDF4FF', '#FCE7F3',
    'transparent',
];

function getHeadingValue(editor: Editor): string {
    if (editor.isActive('heading', { level: 1 })) return 'h1';
    if (editor.isActive('heading', { level: 2 })) return 'h2';
    if (editor.isActive('heading', { level: 3 })) return 'h3';
    if (editor.isActive('heading', { level: 4 })) return 'h4';
    if (editor.isActive('blockquote')) return 'quote';
    if (editor.isActive('codeBlock')) return 'code';
    return 'normal';
}

const PARA_LABELS: Record<string, string> = {
    normal: 'Normal',
    h1: 'Heading 1',
    h2: 'Heading 2',
    h3: 'Heading 3',
    h4: 'Heading 4',
    quote: 'Quote',
    code: 'Code',
};

export function EditorToolbar({ editor, onFindToggle, onAIToggle, onPageSetup, onExport, onShare, onHistory }: EditorToolbarProps) {
    const currentFontSize = editor.getAttributes('textStyle').fontSize?.replace('px', '') || '16';
    const currentFontFamily = editor.getAttributes('textStyle').fontFamily || 'Inter';
    const headingValue = getHeadingValue(editor);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Link dialog state
    const [linkUrl, setLinkUrl] = useState('');
    const [linkOpen, setLinkOpen] = useState(false);

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const path = await apiClient.uploadImage(file);
            const fullUrl = `${API_BASE_URL}${path}`;
            editor.chain().focus().setImage({ src: fullUrl }).run();
        } catch (err) { console.error('Image upload failed:', err); }
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const applyStyle = (value: string) => {
        switch (value) {
            case 'h1': editor.chain().focus().toggleHeading({ level: 1 }).run(); break;
            case 'h2': editor.chain().focus().toggleHeading({ level: 2 }).run(); break;
            case 'h3': editor.chain().focus().toggleHeading({ level: 3 }).run(); break;
            case 'h4': editor.chain().focus().toggleHeading({ level: 4 }).run(); break;
            case 'quote': editor.chain().focus().toggleBlockquote().run(); break;
            case 'code': editor.chain().focus().toggleCodeBlock().run(); break;
            default: editor.chain().focus().setParagraph().run(); break;
        }
    };

    const applyLink = () => {
        const trimmed = linkUrl.trim();
        if (!trimmed) {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
        } else {
            const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
            editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
        }
        setLinkOpen(false);
    };

    const currentTextColor = editor.getAttributes('textStyle').color || '#000000';
    const currentHighlightColor = editor.getAttributes('highlight').color || 'transparent';

    return (
        <div className="border-b bg-background px-2 py-1 flex items-center gap-0.5 sticky top-0 z-10 shadow-sm print:hidden overflow-x-auto">

            {/* ── Para style dropdown ─────────────────────────────── */}
            <Select value={headingValue} onValueChange={applyStyle}>
                <SelectTrigger className="w-[108px] h-7 text-xs gap-1 border-none shadow-none hover:bg-muted/60">
                    <SelectValue>{PARA_LABELS[headingValue] ?? 'Normal'}</SelectValue>
                    <ChevronDown className="h-3 w-3 opacity-40 shrink-0 ml-auto" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="normal"><span className="text-sm">Normal</span></SelectItem>
                    <SelectItem value="h1"><span className="text-2xl font-bold leading-tight">Heading 1</span></SelectItem>
                    <SelectItem value="h2"><span className="text-xl font-bold leading-tight">Heading 2</span></SelectItem>
                    <SelectItem value="h3"><span className="text-lg font-semibold leading-tight">Heading 3</span></SelectItem>
                    <SelectItem value="h4"><span className="text-base font-semibold leading-tight">Heading 4</span></SelectItem>
                    <SelectItem value="quote"><span className="italic border-l-2 pl-2 border-muted-foreground text-sm">Quote</span></SelectItem>
                    <SelectItem value="code"><span className="font-mono text-xs bg-muted px-1 rounded">Code Block</span></SelectItem>
                </SelectContent>
            </Select>

            <Separator orientation="vertical" className="h-5 mx-0.5" />

            {/* ── Font family ─────────────────────────────────────── */}
            <Select value={currentFontFamily} onValueChange={(v) => editor.chain().focus().setFontFamily(v).run()}>
                <SelectTrigger className="w-[96px] h-7 text-xs border-none shadow-none hover:bg-muted/60">
                    <SelectValue placeholder="Font" />
                </SelectTrigger>
                <SelectContent>
                    {fontFamilies.map(f => <SelectItem key={f} value={f} style={{ fontFamily: f }}>{f}</SelectItem>)}
                </SelectContent>
            </Select>

            {/* ── Font size ───────────────────────────────────────── */}
            <Select value={currentFontSize} onValueChange={(v) => editor.chain().focus().setFontSize(`${v}px`).run()}>
                <SelectTrigger className="w-[52px] h-7 text-xs border-none shadow-none hover:bg-muted/60">
                    <SelectValue placeholder="16" />
                </SelectTrigger>
                <SelectContent>
                    {fontSizes.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
            </Select>

            <Separator orientation="vertical" className="h-5 mx-0.5" />

            {/* ── Core formatting ─────────────────────────────────── */}
            <Toggle size="sm" className="h-7 w-7" pressed={editor.isActive('bold')} onPressedChange={() => editor.chain().focus().toggleBold().run()} title="Bold (Ctrl+B)"><Bold className="h-3.5 w-3.5" /></Toggle>
            <Toggle size="sm" className="h-7 w-7" pressed={editor.isActive('italic')} onPressedChange={() => editor.chain().focus().toggleItalic().run()} title="Italic (Ctrl+I)"><Italic className="h-3.5 w-3.5" /></Toggle>
            <Toggle size="sm" className="h-7 w-7" pressed={editor.isActive('underline')} onPressedChange={() => editor.chain().focus().toggleUnderline().run()} title="Underline (Ctrl+U)"><UnderlineIcon className="h-3.5 w-3.5" /></Toggle>
            <Toggle size="sm" className="h-7 w-7" pressed={editor.isActive('strike')} onPressedChange={() => editor.chain().focus().toggleStrike().run()} title="Strike"><Strikethrough className="h-3.5 w-3.5" /></Toggle>

            {/* ── Text color with preset swatches ─────────────────── */}
            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 relative" title="Text Color">
                        <Baseline className="h-3.5 w-3.5" />
                        <div
                            className="absolute bottom-0.5 right-0.5 left-0.5 h-[3px] rounded-sm"
                            style={{ backgroundColor: currentTextColor }}
                        />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-44 p-2" align="start">
                    <p className="text-[9px] font-black uppercase tracking-wider text-muted-foreground mb-1.5">Text Color</p>
                    <div className="grid grid-cols-5 gap-1 mb-2">
                        {TEXT_COLORS.map(c => (
                            <button
                                key={c}
                                title={c}
                                className={cn(
                                    "h-5 w-5 rounded border hover:scale-110 transition-transform focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-primary",
                                    currentTextColor === c ? 'ring-2 ring-primary ring-offset-1' : 'border-border/60'
                                )}
                                style={{ background: c }}
                                onClick={() => editor.chain().focus().setColor(c).run()}
                            />
                        ))}
                    </div>
                    <div className="flex items-center gap-1.5 border-t pt-1.5">
                        <input
                            type="color"
                            className="h-5 w-8 rounded cursor-pointer border border-border/60 p-0.5 bg-transparent"
                            value={currentTextColor}
                            onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
                        />
                        <span className="text-[9px] text-muted-foreground">Custom color</span>
                    </div>
                </PopoverContent>
            </Popover>

            {/* ── Highlight color with preset swatches ─────────────── */}
            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 relative" title="Highlight">
                        <Highlighter className="h-3.5 w-3.5" />
                        <div
                            className="absolute bottom-0.5 right-0.5 left-0.5 h-[3px] rounded-sm border border-border/20"
                            style={{ backgroundColor: currentHighlightColor === 'transparent' ? 'transparent' : currentHighlightColor }}
                        />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-44 p-2" align="start">
                    <p className="text-[9px] font-black uppercase tracking-wider text-muted-foreground mb-1.5">Highlight Color</p>
                    <div className="grid grid-cols-5 gap-1 mb-2">
                        {HIGHLIGHT_COLORS.map(c => (
                            <button
                                key={c}
                                title={c === 'transparent' ? 'None' : c}
                                className={cn(
                                    "h-5 w-5 rounded border hover:scale-110 transition-transform focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-primary",
                                    currentHighlightColor === c ? 'ring-2 ring-primary ring-offset-1' : 'border-border/60',
                                    c === 'transparent' && 'bg-[repeating-linear-gradient(45deg,#ccc_0,#ccc_1px,white_0,white_50%)] bg-[length:6px_6px]'
                                )}
                                style={{ background: c !== 'transparent' ? c : undefined }}
                                onClick={() => {
                                    if (c === 'transparent') {
                                        editor.chain().focus().unsetHighlight().run();
                                    } else {
                                        editor.chain().focus().setHighlight({ color: c }).run();
                                    }
                                }}
                            />
                        ))}
                    </div>
                    <div className="flex items-center gap-1.5 border-t pt-1.5">
                        <input
                            type="color"
                            className="h-5 w-8 rounded cursor-pointer border border-border/60 p-0.5 bg-transparent"
                            value={currentHighlightColor === 'transparent' ? '#fef08a' : currentHighlightColor}
                            onChange={(e) => editor.chain().focus().setHighlight({ color: e.target.value }).run()}
                        />
                        <span className="text-[9px] text-muted-foreground">Custom color</span>
                    </div>
                </PopoverContent>
            </Popover>

            <Separator orientation="vertical" className="h-5 mx-0.5" />

            {/* ── Alignment ───────────────────────────────────────── */}
            <Toggle size="sm" className="h-7 w-7" pressed={editor.isActive({ textAlign: 'left' })} onPressedChange={() => editor.chain().focus().setTextAlign('left').run()} title="Left"><AlignLeft className="h-3.5 w-3.5" /></Toggle>
            <Toggle size="sm" className="h-7 w-7" pressed={editor.isActive({ textAlign: 'center' })} onPressedChange={() => editor.chain().focus().setTextAlign('center').run()} title="Center"><AlignCenter className="h-3.5 w-3.5" /></Toggle>
            <Toggle size="sm" className="h-7 w-7" pressed={editor.isActive({ textAlign: 'right' })} onPressedChange={() => editor.chain().focus().setTextAlign('right').run()} title="Right"><AlignRight className="h-3.5 w-3.5" /></Toggle>
            <Toggle size="sm" className="h-7 w-7" pressed={editor.isActive({ textAlign: 'justify' })} onPressedChange={() => editor.chain().focus().setTextAlign('justify').run()} title="Justify"><AlignJustify className="h-3.5 w-3.5" /></Toggle>

            <Separator orientation="vertical" className="h-5 mx-0.5" />

            {/* ── Lists & indent ──────────────────────────────────── */}
            <Toggle size="sm" className="h-7 w-7" pressed={editor.isActive('bulletList')} onPressedChange={() => editor.chain().focus().toggleBulletList().run()} title="Bullet List"><List className="h-3.5 w-3.5" /></Toggle>
            <Toggle size="sm" className="h-7 w-7" pressed={editor.isActive('orderedList')} onPressedChange={() => editor.chain().focus().toggleOrderedList().run()} title="Numbered List"><ListOrdered className="h-3.5 w-3.5" /></Toggle>
            <Toggle size="sm" className="h-7 w-7" pressed={editor.isActive('taskList')} onPressedChange={() => editor.chain().focus().toggleTaskList().run()} title="Task List"><ListTodo className="h-3.5 w-3.5" /></Toggle>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().indent().run()} title="Indent"><Indent className="h-3.5 w-3.5" /></Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().outdent().run()} title="Outdent"><Outdent className="h-3.5 w-3.5" /></Button>

            <Separator orientation="vertical" className="h-5 mx-0.5" />

            {/* ── Insert ──────────────────────────────────────────── */}
            <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title="Insert Table (3×3)"
                onClick={() => {
                    const ok = editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
                    if (!ok) {
                        toast.error('Click inside the document first, then insert the table.');
                    }
                }}
            >
                <Table className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => fileInputRef.current?.click()} title="Image"><ImageIcon className="h-3.5 w-3.5" /></Button>
            <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleImageUpload} />

            {/* ── Link dialog (Popover replaces window.prompt) ─────── */}
            <Popover
                open={linkOpen}
                onOpenChange={(open) => {
                    setLinkOpen(open);
                    if (open) setLinkUrl(editor.getAttributes('link').href || '');
                }}
            >
                <PopoverTrigger asChild>
                    <Button
                        variant="ghost"
                        size="icon"
                        className={cn('h-7 w-7', editor.isActive('link') && 'bg-muted text-primary')}
                        title="Insert / Edit Link"
                    >
                        <Link className="h-3.5 w-3.5" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-72 p-3" align="start">
                    <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-2">
                        {editor.isActive('link') ? 'Edit Link' : 'Insert Link'}
                    </p>
                    <div className="flex flex-col gap-2">
                        <input
                            className="flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            placeholder="https://example.com"
                            value={linkUrl}
                            onChange={(e) => setLinkUrl(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') { e.preventDefault(); applyLink(); }
                                if (e.key === 'Escape') setLinkOpen(false);
                            }}
                            autoFocus
                        />
                        <div className="flex gap-1.5">
                            <Button size="sm" className="flex-1 h-7 text-xs" onClick={applyLink}>
                                {editor.isActive('link') ? 'Update' : 'Apply'}
                            </Button>
                            {editor.isActive('link') && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs gap-1"
                                    onClick={() => {
                                        editor.chain().focus().extendMarkRange('link').unsetLink().run();
                                        setLinkOpen(false);
                                    }}
                                >
                                    <Unlink2 className="h-3 w-3" /> Remove
                                </Button>
                            )}
                        </div>
                    </div>
                </PopoverContent>
            </Popover>

            <Separator orientation="vertical" className="h-5 mx-0.5" />

            {/* ── Clear formatting ────────────────────────────────── */}
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()} title="Clear Formatting"><RemoveFormatting className="h-3.5 w-3.5" /></Button>

            {/* ── Overflow: everything else ───────────────────────── */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 ml-auto shrink-0" title="More"><MoreHorizontal className="h-3.5 w-3.5" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-52" align="end">
                    {/* Text variants */}
                    <DropdownMenuItem onClick={() => editor.chain().focus().toggleSubscript().run()}><Subscript className="h-4 w-4 mr-2" />Subscript</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor.chain().focus().toggleSuperscript().run()}><Superscript className="h-4 w-4 mr-2" />Superscript</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor.chain().focus().toggleCode().run()}><Code className="h-4 w-4 mr-2" />Inline Code</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {/* Block */}
                    <DropdownMenuItem onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus className="h-4 w-4 mr-2" />Divider</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor.chain().focus().insertContent({ type: 'signature' }).run()}><PenLine className="h-4 w-4 mr-2" />Signature</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={onFindToggle}><Search className="h-4 w-4 mr-2" />Find & Replace</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor.chain().focus().selectAll().run()}><MousePointer2 className="h-4 w-4 mr-2" />Select All</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {/* Document actions */}
                    <DropdownMenuItem onClick={onHistory}><History className="h-4 w-4 mr-2" />Version History</DropdownMenuItem>
                    <DropdownMenuItem onClick={onShare}><Share2 className="h-4 w-4 mr-2" />Share</DropdownMenuItem>
                    <DropdownMenuItem onClick={onExport}><Download className="h-4 w-4 mr-2" />Export</DropdownMenuItem>
                    <DropdownMenuItem onClick={onPageSetup}><Settings className="h-4 w-4 mr-2" />Page Setup</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => window.print()}><Printer className="h-4 w-4 mr-2" />Print</DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );
}
