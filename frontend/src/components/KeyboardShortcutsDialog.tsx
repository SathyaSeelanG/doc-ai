/**
 * KeyboardShortcutsDialog – triggered by Ctrl+/ or a toolbar button.
 * Shows all available keyboard shortcuts.
 */
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Keyboard } from 'lucide-react';

interface KeyboardShortcutsDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

const SECTIONS = [
    {
        title: 'Editing',
        shortcuts: [
            ['Ctrl + Z',       'Undo'],
            ['Ctrl + Y',       'Redo'],
            ['Ctrl + A',       'Select All'],
            ['Ctrl + X',       'Cut'],
            ['Ctrl + C',       'Copy'],
            ['Ctrl + V',       'Paste'],
            ['Ctrl + D',       'Duplicate line'],
            ['Delete',         'Delete selected'],
        ],
    },
    {
        title: 'Text Formatting',
        shortcuts: [
            ['Ctrl + B',       'Bold'],
            ['Ctrl + I',       'Italic'],
            ['Ctrl + U',       'Underline'],
            ['Ctrl + Shift + S', 'Strikethrough'],
            ['Ctrl + E',       'Center align'],
            ['Tab',            'Indent'],
            ['Shift + Tab',    'Outdent'],
        ],
    },
    {
        title: 'Document',
        shortcuts: [
            ['Ctrl + S',       'Save'],
            ['Ctrl + P',       'Print'],
            ['Ctrl + F',       'Find & Replace'],
            ['Ctrl + Shift + A', 'Toggle AI sidebar'],
            ['Ctrl + Shift + F', 'Focus mode'],
            ['Ctrl + Shift + O', 'Toggle outline'],
            ['Ctrl + /',       'Show shortcuts'],
        ],
    },
    {
        title: 'Headings',
        shortcuts: [
            ['Ctrl + Alt + 1', 'Heading 1'],
            ['Ctrl + Alt + 2', 'Heading 2'],
            ['Ctrl + Alt + 3', 'Heading 3'],
            ['Ctrl + Alt + 0', 'Normal paragraph'],
        ],
    },
];

function Kbd({ children }: { children: React.ReactNode }) {
    return (
        <kbd className="inline-flex items-center gap-0.5 rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground leading-none">
            {children}
        </kbd>
    );
}

export function KeyboardShortcutsDialog({ open, onOpenChange }: KeyboardShortcutsDialogProps) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Keyboard className="h-5 w-5" />
                        Keyboard Shortcuts
                    </DialogTitle>
                </DialogHeader>

                <div className="grid grid-cols-2 gap-6 pt-2">
                    {SECTIONS.map((section) => (
                        <div key={section.title}>
                            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                                {section.title}
                            </h3>
                            <div className="space-y-1.5">
                                {section.shortcuts.map(([keys, desc]) => (
                                    <div key={keys} className="flex items-center justify-between gap-4">
                                        <span className="text-sm text-foreground">{desc}</span>
                                        <Kbd>{keys}</Kbd>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
}
