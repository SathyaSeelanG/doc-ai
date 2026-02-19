import React, {
    useState,
    useEffect,
    useCallback,
    forwardRef,
    useImperativeHandle,
    useMemo,
} from 'react';
import { Editor, Range } from '@tiptap/core';
import { cn } from '../lib/utils';
import { ChevronRight, ArrowLeft } from 'lucide-react';

export interface SlashCommandItem {
    title: string;
    description: string;
    icon: React.ReactNode;
    command?: ({ editor, range }: { editor: Editor; range: Range }) => void;
    subItems?: SlashCommandItem[];
    category?: string;
}

interface SlashCommandListProps {
    items: SlashCommandItem[];
    command: (item: SlashCommandItem) => void;
    editor: Editor;
    range: Range;
}

export const SlashCommandList = forwardRef((props: SlashCommandListProps, ref) => {
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [path, setPath] = useState<SlashCommandItem[]>([]);

    // We use the top-level items from props, or subItems from the current path
    const currentItems = useMemo(() => {
        if (path.length > 0) {
            const last = path[path.length - 1];
            return last.subItems || [];
        }

        // Root level: Group items into categories if they have them
        // For simplicity, we just filter unique main entries if they represent a category
        return props.items;
    }, [props.items, path]);

    const selectItem = useCallback(
        (index: number) => {
            const item = currentItems[index];

            if (item) {
                if (item.subItems && item.subItems.length > 0) {
                    setPath([...path, item]);
                    setSelectedIndex(0);
                } else if (item.command) {
                    props.command(item);
                }
            }
        },
        [currentItems, path, props]
    );

    const goBack = useCallback(() => {
        setPath(path.slice(0, -1));
        setSelectedIndex(0);
    }, [path]);

    useEffect(() => {
        setSelectedIndex(0);
    }, [currentItems]);

    // Reset path when props.items changes significantly (e.g. search query)
    // If the user types a search, we probably want to show the flat filtered results
    useEffect(() => {
        if (props.items.length !== currentItems.length && path.length > 0) {
            // Maybe don't reset if it's just a filter within the sub-menu?
            // For now, let's keep it simple: if search happens, we might want to stay in path or reset.
            // Tiptap's suggestion automatically filters the props.items.
        }
    }, [props.items]);

    useImperativeHandle(ref, () => ({
        onKeyDown: ({ event }: { event: KeyboardEvent }) => {
            if (event.key === 'ArrowUp') {
                setSelectedIndex((selectedIndex + currentItems.length - 1) % currentItems.length);
                return true;
            }

            if (event.key === 'ArrowDown') {
                setSelectedIndex((selectedIndex + 1) % currentItems.length);
                return true;
            }

            if (event.key === 'Enter') {
                selectItem(selectedIndex);
                return true;
            }

            if (event.key === 'Escape') {
                if (path.length > 0) {
                    goBack();
                    return true;
                }
            }

            if (event.key === 'Backspace' && path.length > 0) {
                // Potential issue: backspace is used for typing. 
                // Only go back if at start of string? Tiptap handles the text.
            }

            return false;
        },
    }));

    if (currentItems.length === 0) {
        return null;
    }

    return (
        <div className="z-50 w-52 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl px-1 py-1 transition-all animate-in fade-in slide-in-from-bottom-1 duration-200">
            <div className="space-y-px">
                {currentItems.map((item: SlashCommandItem, index: number) => (
                    <button
                        className={cn(
                            "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left transition-all",
                            index === selectedIndex
                                ? "bg-slate-900 text-white"
                                : "text-slate-600 hover:bg-slate-50"
                        )}
                        key={index}
                        onClick={() => selectItem(index)}
                    >
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                            <span className="text-[11px] font-bold tracking-tight truncate">{item.title}</span>
                        </div>
                        <span className={cn(
                            "text-[8px] font-black uppercase tracking-widest opacity-40 shrink-0",
                            index === selectedIndex ? "text-white" : "text-slate-400"
                        )}>
                            {item.subItems ? 'Next' : 'Cmd'}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
});

SlashCommandList.displayName = 'SlashCommandList';

