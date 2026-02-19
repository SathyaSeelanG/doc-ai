import { Editor } from '@tiptap/react';
import {
    Bold, Italic, Underline as UnderlineIcon, Strikethrough,
    Superscript, Subscript,
    AlignLeft, AlignCenter, AlignRight, AlignJustify,
    List, ListOrdered, ListTodo,
    Image as ImageIcon, Table, Undo, Redo, Printer, Highlighter,
    Baseline, Code, Search, Indent, Outdent, Sparkles, Settings,
    RemoveFormatting, Minus, Quote, Code2, MousePointer2, Smile,
    Sigma, PenLine, Share2, History, Download, MoreHorizontal, Link, ChevronDown,
} from 'lucide-react';
import { Button } from './ui/button';
import { Separator } from './ui/separator';
import { Toggle } from './ui/toggle';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useRef } from 'react';
import { apiClient } from '../lib/api';
import { API_BASE_URL } from '../lib/types';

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
    'Inter','Arial','Helvetica','Times New Roman','Georgia','Courier New',
    'Roboto','Open Sans','Lato','Montserrat','Oswald','Source Sans Pro',
    'Raleway','PT Sans','Merriweather','Nunito','Lora','Playfair Display',
    'Poppins','Kanit','Rubik','Noto Sans','PT Serif','Bebas Neue',
    'Cabin','Fira Sans','Quicksand','Exo','Inconsolata','Pacifico',
    'Caveat','Dancing Script','Great Vibes','Satisfy','Lobster',
    'Titillium Web','Ubuntu','Josefin Sans','Dosis','Teko',
];

const fontSizes = ['8','9','10','11','12','13','14','15','16','18','20','22','24','26','28','30','32','36','40','44','48','54','60','72'];

const lineHeights = [
    { name: 'Single', value: '1.0' },
    { name: '1.15',   value: '1.15' },
    { name: '1.5',    value: '1.5' },
    { name: 'Double', value: '2.0' },
];

function getHeadingValue(editor: Editor): string {
    if (editor.isActive('heading', { level: 1 })) return 'h1';
    if (editor.isActive('heading', { level: 2 })) return 'h2';
    if (editor.isActive('heading', { level: 3 })) return 'h3';
    if (editor.isActive('heading', { level: 4 })) return 'h4';
    if (editor.isActive('blockquote'))             return 'quote';
    if (editor.isActive('codeBlock'))              return 'code';
    return 'normal';
}

export function EditorToolbar({ editor, onFindToggle, onAIToggle, onPageSetup, onExport, onShare, onHistory }: EditorToolbarProps) {
    const currentFontSize   = editor.getAttributes('textStyle').fontSize?.replace('px', '') || '16';
    const currentFontFamily = editor.getAttributes('textStyle').fontFamily || 'Inter';
    const headingValue      = getHeadingValue(editor);
    const fileInputRef      = useRef<HTMLInputElement>(null);

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const path    = await apiClient.uploadImage(file);
            const fullUrl = `${API_BASE_URL}${path}`;
            editor.chain().focus().setImage({ src: fullUrl }).run();
        } catch (err) { console.error('Image upload failed:', err); }
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const applyStyle = (value: string) => {
        switch (value) {
            case 'h1':    editor.chain().focus().toggleHeading({ level: 1 }).run(); break;
            case 'h2':    editor.chain().focus().toggleHeading({ level: 2 }).run(); break;
            case 'h3':    editor.chain().focus().toggleHeading({ level: 3 }).run(); break;
            case 'h4':    editor.chain().focus().toggleHeading({ level: 4 }).run(); break;
            case 'quote': editor.chain().focus().toggleBlockquote().run(); break;
            case 'code':  editor.chain().focus().toggleCodeBlock().run();  break;
            default:      editor.chain().focus().setParagraph().run();     break;
        }
    };

    return (
        <div className="border-b bg-background px-2 py-1.5 flex flex-wrap items-center gap-1 sticky top-0 z-10 shadow-sm print:hidden">
            {/* History */}
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} title="Undo"><Undo className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} title="Redo"><Redo className="h-4 w-4" /></Button>
            <Separator orientation="vertical" className="h-6 mx-1" />

            {/* Paragraph style */}
            <Select value={headingValue} onValueChange={applyStyle}>
                <SelectTrigger className="w-[130px] h-8 text-xs">
                    <SelectValue />
                    <ChevronDown className="h-3 w-3 opacity-50 ml-auto shrink-0" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="normal"><span className="text-sm">Normal Text</span></SelectItem>
                    <SelectItem value="h1"><span className="text-2xl font-bold leading-tight">Heading 1</span></SelectItem>
                    <SelectItem value="h2"><span className="text-xl font-bold leading-tight">Heading 2</span></SelectItem>
                    <SelectItem value="h3"><span className="text-lg font-semibold leading-tight">Heading 3</span></SelectItem>
                    <SelectItem value="h4"><span className="text-base font-semibold leading-tight">Heading 4</span></SelectItem>
                    <SelectItem value="quote"><span className="italic border-l-2 pl-2 border-muted-foreground text-sm">Quote</span></SelectItem>
                    <SelectItem value="code"><span className="font-mono text-xs bg-muted px-1 rounded">Code Block</span></SelectItem>
                </SelectContent>
            </Select>

            {/* Font family */}
            <Select value={currentFontFamily} onValueChange={(v) => editor.chain().focus().setFontFamily(v).run()}>
                <SelectTrigger className="w-[110px] h-8 text-xs"><SelectValue placeholder="Font" /></SelectTrigger>
                <SelectContent>
                    {fontFamilies.map(f => <SelectItem key={f} value={f} style={{ fontFamily: f }}>{f}</SelectItem>)}
                </SelectContent>
            </Select>

            {/* Font size */}
            <Select value={currentFontSize} onValueChange={(v) => editor.chain().focus().setFontSize(`${v}px`).run()}>
                <SelectTrigger className="w-[64px] h-8 text-xs"><SelectValue placeholder="Size" /></SelectTrigger>
                <SelectContent>
                    {fontSizes.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
            </Select>
            <Separator orientation="vertical" className="h-6 mx-1" />

            {/* Core formatting */}
            <Toggle size="sm" pressed={editor.isActive('bold')} onPressedChange={() => editor.chain().focus().toggleBold().run()} title="Bold (Ctrl+B)"><Bold className="h-4 w-4" /></Toggle>
            <Toggle size="sm" pressed={editor.isActive('italic')} onPressedChange={() => editor.chain().focus().toggleItalic().run()} title="Italic (Ctrl+I)"><Italic className="h-4 w-4" /></Toggle>
            <Toggle size="sm" pressed={editor.isActive('underline')} onPressedChange={() => editor.chain().focus().toggleUnderline().run()} title="Underline (Ctrl+U)"><UnderlineIcon className="h-4 w-4" /></Toggle>
            <Toggle size="sm" pressed={editor.isActive('strike')} onPressedChange={() => editor.chain().focus().toggleStrike().run()} title="Strikethrough"><Strikethrough className="h-4 w-4" /></Toggle>

            {/* Text color */}
            <div className="relative" title="Text Color">
                <Button variant="ghost" size="icon" className="h-8 w-8 relative" onClick={() => document.getElementById('tb-txtColor')?.click()}>
                    <Baseline className="h-4 w-4" />
                    <div className="absolute bottom-1 right-1 left-1 h-1 rounded-sm" style={{ backgroundColor: editor.getAttributes('textStyle').color || '#000' }} />
                </Button>
                <input id="tb-txtColor" type="color" className="absolute opacity-0 w-0 h-0 pointer-events-none" onChange={(e) => editor.chain().focus().setColor(e.target.value).run()} />
            </div>
            {/* Highlight color */}
            <div className="relative" title="Highlight">
                <Button variant="ghost" size="icon" className="h-8 w-8 relative" onClick={() => document.getElementById('tb-hlColor')?.click()}>
                    <Highlighter className="h-4 w-4" />
                    <div className="absolute bottom-1 right-1 left-1 h-1 rounded-sm" style={{ backgroundColor: editor.getAttributes('highlight').color || 'transparent' }} />
                </Button>
                <input id="tb-hlColor" type="color" className="absolute opacity-0 w-0 h-0 pointer-events-none" onChange={(e) => editor.chain().focus().setHighlight({ color: e.target.value }).run()} />
            </div>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()} title="Clear Formatting"><RemoveFormatting className="h-4 w-4" /></Button>
            <Separator orientation="vertical" className="h-6 mx-1" />

            {/* Alignment */}
            <Toggle size="sm" pressed={editor.isActive({ textAlign: 'left' })} onPressedChange={() => editor.chain().focus().setTextAlign('left').run()} title="Align Left"><AlignLeft className="h-4 w-4" /></Toggle>
            <Toggle size="sm" pressed={editor.isActive({ textAlign: 'center' })} onPressedChange={() => editor.chain().focus().setTextAlign('center').run()} title="Center"><AlignCenter className="h-4 w-4" /></Toggle>
            <Toggle size="sm" pressed={editor.isActive({ textAlign: 'right' })} onPressedChange={() => editor.chain().focus().setTextAlign('right').run()} title="Align Right"><AlignRight className="h-4 w-4" /></Toggle>
            <Toggle size="sm" pressed={editor.isActive({ textAlign: 'justify' })} onPressedChange={() => editor.chain().focus().setTextAlign('justify').run()} title="Justify"><AlignJustify className="h-4 w-4" /></Toggle>

            {/* Line height */}
            <Select onValueChange={(v) => editor.chain().focus().setLineHeight(v).run()}>
                <SelectTrigger className="w-[76px] h-8 text-xs"><SelectValue placeholder="Spacing" /></SelectTrigger>
                <SelectContent>
                    {lineHeights.map(lh => <SelectItem key={lh.value} value={lh.value}>{lh.name}</SelectItem>)}
                </SelectContent>
            </Select>
            <Separator orientation="vertical" className="h-6 mx-1" />

            {/* Lists & indent */}
            <Toggle size="sm" pressed={editor.isActive('bulletList')} onPressedChange={() => editor.chain().focus().toggleBulletList().run()} title="Bullet List"><List className="h-4 w-4" /></Toggle>
            <Toggle size="sm" pressed={editor.isActive('orderedList')} onPressedChange={() => editor.chain().focus().toggleOrderedList().run()} title="Numbered List"><ListOrdered className="h-4 w-4" /></Toggle>
            <Toggle size="sm" pressed={editor.isActive('taskList')} onPressedChange={() => editor.chain().focus().toggleTaskList().run()} title="Task List"><ListTodo className="h-4 w-4" /></Toggle>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => editor.chain().focus().indent().run()} title="Indent"><Indent className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => editor.chain().focus().outdent().run()} title="Outdent"><Outdent className="h-4 w-4" /></Button>
            <Separator orientation="vertical" className="h-6 mx-1" />

            {/* Insert */}
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} title="Insert Table"><Table className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => fileInputRef.current?.click()} title="Insert Image"><ImageIcon className="h-4 w-4" /></Button>
            <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleImageUpload} />
            <Button variant="ghost" size="icon" className="h-8 w-8" title="Insert Link" onClick={() => {
                const prev = editor.getAttributes('link').href;
                const url  = window.prompt('Enter URL', prev);
                if (url === null) return;
                if (url === '') { editor.chain().focus().extendMarkRange('link').unsetLink().run(); return; }
                editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
            }}><Link className="h-4 w-4" /></Button>
            <Separator orientation="vertical" className="h-6 mx-1" />

            {/* More (overflow) */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="More Formatting"><MoreHorizontal className="h-4 w-4" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-48">
                    <DropdownMenuItem onClick={() => editor.chain().focus().toggleSubscript().run()}><Subscript className="h-4 w-4 mr-2" />Subscript</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor.chain().focus().toggleSuperscript().run()}><Superscript className="h-4 w-4 mr-2" />Superscript</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor.chain().focus().toggleCode().run()}><Code className="h-4 w-4 mr-2" />Inline Code</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote className="h-4 w-4 mr-2" />Blockquote</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor.chain().focus().toggleCodeBlock().run()}><Code2 className="h-4 w-4 mr-2" />Code Block</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus className="h-4 w-4 mr-2" />Horizontal Rule</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => editor.chain().focus().insertContent({ type: 'signature' }).run()}><PenLine className="h-4 w-4 mr-2" />Signature</DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            {/* Emoji */}
            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Emoji"><Smile className="h-4 w-4" /></Button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-2">
                    <div className="grid grid-cols-8 gap-1">
                        {['😀','😃','😄','😁','😅','😂','🤣','😊','😇','🙂','🙃','😉','😌','😍','🥰','😘','😎','🥳','😏','😒','😔','😕','😣','😫','🥺','😢','😭','😤','😠','😡','🤯','😳','🥵','😱','🤔','😴','🤢','🤧','😷','👍','👎','👏','🙌','🎉','❤️','💙','💛','🧡','💜','⭐','🔥','✨','💡','📝','📌','✅','❌'].map(e => (
                            <button key={e} className="h-8 w-8 flex items-center justify-center hover:bg-muted rounded text-lg" onClick={() => editor.chain().focus().insertContent(e).run()}>{e}</button>
                        ))}
                    </div>
                </PopoverContent>
            </Popover>

            {/* Special chars */}
            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Special Characters"><Sigma className="h-4 w-4" /></Button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-2">
                    <div className="grid grid-cols-8 gap-1">
                        {['©','®','™','§','¶','†','‡','•','–','—','±','×','÷','≈','≠','≤','≥','∞','∠','∧','∨','∩','∪','∫','∴','∵','∅','∇','∏','∑','√','α','β','γ','δ','ε','θ','λ','μ','π','σ','φ','ψ','ω','Δ','Σ','Ω'].map(c => (
                            <button key={c} className="h-8 w-8 flex items-center justify-center hover:bg-muted rounded text-base" onClick={() => editor.chain().focus().insertContent(c).run()}>{c}</button>
                        ))}
                    </div>
                </PopoverContent>
            </Popover>
            <Separator orientation="vertical" className="h-6 mx-1" />

            {/* Edit tools */}
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onFindToggle} title="Find & Replace (Ctrl+F)"><Search className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => editor.chain().focus().selectAll().run()} title="Select All"><MousePointer2 className="h-4 w-4" /></Button>
            <Separator orientation="vertical" className="h-6 mx-1" />

            {/* Document actions */}
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onHistory} title="Version History"><History className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onShare} title="Share"><Share2 className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onExport} title="Export"><Download className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onPageSetup} title="Page Setup"><Settings className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => window.print()} title="Print"><Printer className="h-4 w-4" /></Button>
            <Separator orientation="vertical" className="h-6 mx-1" />

            {/* AI button */}
            <Button variant="ghost" size="sm" className="h-8 px-3 gap-1.5 text-xs text-purple-600 hover:text-purple-700 hover:bg-purple-50 border border-purple-200" onClick={onAIToggle} title="AI Co-pilot (Ctrl+Shift+A)">
                <Sparkles className="h-3.5 w-3.5" />AI
            </Button>
        </div>
    );
}
