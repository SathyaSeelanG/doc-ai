import { useState, useEffect } from 'react';
import { Editor } from '@tiptap/react';
import { Search, X, ChevronUp, ChevronDown, Replace, ReplaceAll } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface FindReplaceDialogProps {
    editor: Editor;
    isOpen: boolean;
    onClose: () => void;
}

export function FindReplaceDialog({ editor, isOpen, onClose }: FindReplaceDialogProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [replaceTerm, setReplaceTerm] = useState('');
    const [results, setResults] = useState<{ from: number; to: number }[]>([]);
    const [currentIndex, setCurrentIndex] = useState(-1);

    useEffect(() => {
        if (searchTerm) {
            findMatches();
        } else {
            setResults([]);
            setCurrentIndex(-1);
        }
    }, [searchTerm, editor.state.doc]);

    const findMatches = () => {
        const { doc } = editor.state;
        const matches: { from: number; to: number }[] = [];

        if (!searchTerm) return;

        try {
            const regex = new RegExp(searchTerm, 'gi'); // Case insensitive for now

            doc.descendants((node, pos) => {
                if (node.isText && node.text) {
                    let match;
                    while ((match = regex.exec(node.text)) !== null) {
                        matches.push({
                            from: pos + match.index,
                            to: pos + match.index + match[0].length,
                        });
                    }
                }
            });

            setResults(matches);
            if (matches.length > 0 && currentIndex === -1) {
                setCurrentIndex(0);
                highlightMatch(matches[0]);
            } else if (matches.length === 0) {
                setCurrentIndex(-1);
            }
        } catch (e) {
            console.error('Invalid regex or search error', e);
        }
    };

    const highlightMatch = (match: { from: number; to: number }) => {
        editor.commands.setTextSelection({ from: match.from, to: match.to });
        editor.commands.scrollIntoView();
    };

    const nextMatch = () => {
        if (results.length === 0) return;
        const next = (currentIndex + 1) % results.length;
        setCurrentIndex(next);
        highlightMatch(results[next]);
    };

    const prevMatch = () => {
        if (results.length === 0) return;
        const prev = (currentIndex - 1 + results.length) % results.length;
        setCurrentIndex(prev);
        highlightMatch(results[prev]);
    };

    const replace = () => {
        if (currentIndex === -1 || results.length === 0) return;

        const match = results[currentIndex];

        // Ensure we are replacing the correct range (verify text hasn't changed underneath too much)
        // Ideally Tiptap commands handle this transactionally.

        editor.chain()
            .setTextSelection({ from: match.from, to: match.to })
            .insertContent(replaceTerm)
            .run();

        // After replace, re-run find to update positions
        // This is tricky because positions shift.
        // Simple hack: Re-run find after short delay or rely on useEffect dependency
        setTimeout(findMatches, 50);
    };

    const replaceAll = () => {
        if (!searchTerm) return;

        // Replace all occurrences
        // We must do this from back to front to avoid position shifts invalidating subsequent matches

        const { doc } = editor.state;
        const regex = new RegExp(searchTerm, 'gi');
        const matches: { from: number; to: number }[] = [];

        doc.descendants((node, pos) => {
            if (node.isText && node.text) {
                let match;
                while ((match = regex.exec(node.text)) !== null) {
                    matches.push({
                        from: pos + match.index,
                        to: pos + match.index + match[0].length,
                    });
                }
            }
        });

        if (matches.length === 0) return;

        editor.chain().focus();

        // Reverse iterate
        for (let i = matches.length - 1; i >= 0; i--) {
            const match = matches[i];
            editor.chain()
                .setTextSelection({ from: match.from, to: match.to })
                .insertContent(replaceTerm)
                .run();
        }

        setSearchTerm(''); // Clear search after replace all
    };

    if (!isOpen) return null;

    return (
        <div className="absolute top-14 right-4 bg-background border shadow-xl rounded-lg p-3 w-80 z-50 flex flex-col gap-2">
            <div className="flex justify-between items-center mb-1">
                <span className="text-sm font-semibold">Find & Replace</span>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onClose}>
                    <X className="h-4 w-4" />
                </Button>
            </div>

            <div className="flex gap-1 items-center">
                <Input
                    placeholder="Find..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="h-8 text-xs"
                />
                <span className="text-xs text-muted-foreground whitespace-nowrap w-16 text-right">
                    {results.length > 0 ? `${currentIndex + 1} of ${results.length}` : '0 found'}
                </span>
            </div>

            <div className="flex gap-1">
                <Button variant="outline" size="sm" className="h-7 px-2" onClick={prevMatch} disabled={results.length === 0}>
                    <ChevronUp className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="sm" className="h-7 px-2" onClick={nextMatch} disabled={results.length === 0}>
                    <ChevronDown className="h-4 w-4" />
                </Button>
            </div>

            <div className="flex gap-1 items-center mt-2">
                <Input
                    placeholder="Replace with..."
                    value={replaceTerm}
                    onChange={(e) => setReplaceTerm(e.target.value)}
                    className="h-8 text-xs"
                />
            </div>

            <div className="flex gap-2 justify-end mt-1">
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={replace}>
                    Replace
                </Button>
                <Button variant="default" size="sm" className="h-7 text-xs" onClick={replaceAll}>
                    Replace All
                </Button>
            </div>
        </div>
    );
}
