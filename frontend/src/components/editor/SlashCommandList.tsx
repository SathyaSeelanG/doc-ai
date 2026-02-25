import React, {
    useState,
    useEffect,
    useCallback,
    forwardRef,
    useImperativeHandle,
    useMemo,
} from 'react';
import { Editor, Range } from '@tiptap/core';
import { cn } from '@/lib/utils';
import { ChevronRight, ArrowLeft, Sparkles, Command } from 'lucide-react';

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

    const currentItems = useMemo(() => {
        if (path.length > 0) {
            const last = path[path.length - 1];
            return last.subItems || [];
        }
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
            return false;
        },
    }));

    if (currentItems.length === 0) return null;

    return (
        <div className="z-50 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white/90 backdrop-blur-xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] p-1.5 transition-all animate-in zoom-in-95 duration-200">
            {path.length > 0 && (
                <button
                    onClick={goBack}
                    className="flex items-center gap-2 w-full px-2 py-1.5 text-[10px] font-bold text-slate-400 hover:text-indigo-600 transition-colors border-b border-slate-100 mb-1"
                >
                    <ArrowLeft className="h-3 w-3" />
                    Back to root
                </button>
            )}

            <div className="space-y-0.5 max-h-[350px] overflow-y-auto scrollbar-none">
                {currentItems.map((item: SlashCommandItem, index: number) => {
                    const isAI = item.title.startsWith('/') || item.category === 'AI';

                    return (
                        <button
                            className={cn(
                                "group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-all duration-200",
                                index === selectedIndex
                                    ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/20"
                                    : "text-slate-600 hover:bg-slate-50"
                            )}
                            key={index}
                            onClick={() => selectItem(index)}
                        >
                            <div className={cn(
                                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border shadow-sm transition-colors",
                                index === selectedIndex
                                    ? "bg-white/20 border-white/20 text-white"
                                    : cn("bg-white border-slate-100", isAI ? "text-indigo-500" : "text-slate-400")
                            )}>
                                {item.icon}
                            </div>

                            <div className="flex flex-col flex-1 min-w-0">
                                <span className={cn(
                                    "text-[12px] font-bold tracking-tight truncate",
                                    index === selectedIndex ? "text-white" : "text-slate-900"
                                )}>
                                    {item.title}
                                </span>
                                <span className={cn(
                                    "text-[10px] truncate leading-tight opacity-70",
                                    index === selectedIndex ? "text-indigo-100" : "text-slate-500"
                                )}>
                                    {item.description}
                                </span>
                            </div>

                            {item.subItems && (
                                <ChevronRight className={cn("h-3.5 w-3.5 opacity-40", index === selectedIndex ? "text-white" : "text-slate-400")} />
                            )}
                        </button>
                    );
                })}
            </div>

            <div className="mt-1.5 px-3 py-1.5 border-t border-slate-100/50 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                    <Command className="h-2.5 w-2.5 text-slate-300" />
                    <span className="text-[8px] font-black text-slate-300 uppercase tracking-widest">DocuMate AI</span>
                </div>
                <span className="text-[8px] font-black text-indigo-400 uppercase tracking-widest animate-pulse">Press Enter to select</span>
            </div>
        </div>
    );
});

SlashCommandList.displayName = 'SlashCommandList';
