import React from 'react';
import { cn } from '@/lib/utils';

export interface SidebarCommand {
    id: string;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    text?: string;
}

interface SlashCommandPopoverProps {
    suggestions: SidebarCommand[];
    selectedIndex: number;
    onSelect: (cmd: SidebarCommand) => void;
    onHover: (index: number) => void;
}

export function SlashCommandPopover({ suggestions, selectedIndex, onSelect, onHover }: SlashCommandPopoverProps) {
    if (suggestions.length === 0) return null;

    return (
        <div className="absolute bottom-[220px] left-4 right-4 z-50 animate-in slide-in-from-bottom-1 fade-in duration-200">
            <div className="bg-white border border-slate-200 rounded-lg shadow-xl p-1 overflow-hidden ring-1 ring-black/5">
                <div className="max-h-[180px] overflow-y-auto space-y-px">
                    {suggestions.map((suggestion, index) => (
                        <button
                            key={suggestion.id}
                            className={cn(
                                "group flex w-full items-center justify-between px-3 py-1.5 rounded-md text-left transition-all",
                                index === selectedIndex ? "bg-indigo-600 text-white" : "hover:bg-slate-50"
                            )}
                            onClick={() => onSelect(suggestion)}
                            onMouseEnter={() => onHover(index)}
                        >
                            <span className="text-[11px] font-bold tracking-tight">{suggestion.title}</span>
                            <span className={cn(
                                "text-[8px] font-medium uppercase tracking-widest opacity-50",
                                index === selectedIndex ? "text-white" : "text-slate-400"
                            )}>Command</span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
