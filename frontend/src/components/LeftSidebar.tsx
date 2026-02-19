import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Home,
    Undo2,
    Redo2,
    Save,
    FileDown,
    History,
    Settings2,
    Share2,
    Sparkles,
    Search,
    Plus,
    FileText,
    PieChart,
    Trash2,
    ChevronLeft,
    ChevronRight,
    Layout
} from 'lucide-react';
import { Button } from './ui/button';
import { cn } from '@/lib/utils';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";

interface LeftSidebarProps {
    onUndo: () => void;
    onRedo: () => void;
    onSave: () => void;
    onExport: () => void;
    onHistory: () => void;
    onPageSetup: () => void;
    onShare: () => void;
    onAISidebar: () => void;
    isSaving?: boolean;
    canUndo?: boolean;
    canRedo?: boolean;
}

export function LeftSidebar({
    onUndo,
    onRedo,
    onSave,
    onExport,
    onHistory,
    onPageSetup,
    onShare,
    onAISidebar,
    isSaving,
    canUndo,
    canRedo
}: LeftSidebarProps) {
    const navigate = useNavigate();
    const [isCollapsed, setIsCollapsed] = React.useState(false);

    const menuItems = [
        { icon: Save, label: 'Save document', onClick: onSave, color: 'text-blue-600', loading: isSaving },
        { icon: Layout, label: 'Page Setup', onClick: onPageSetup, color: 'text-indigo-600' },
        { icon: History, label: 'Version History', onClick: onHistory, color: 'text-orange-600' },
        { icon: Share2, label: 'Share Document', onClick: onShare, color: 'text-teal-600' },
        { icon: FileDown, label: 'Export Document', onClick: onExport, color: 'text-green-600' },
    ];

    const aiItems = [
        { icon: Sparkles, label: 'AI Co-pilot', onClick: onAISidebar, color: 'text-purple-600' },
        { icon: PieChart, label: 'Document Insights', onClick: onAISidebar, color: 'text-pink-600' },
    ];

    return (
        <TooltipProvider delayDuration={0}>
            <div className={cn(
                "h-full border-r bg-background/50 backdrop-blur-xl transition-all duration-300 flex flex-col relative z-50",
                isCollapsed ? "w-[70px]" : "w-[260px]"
            )}>
                {/* Header */}
                <div className="p-4 border-b flex items-center justify-between h-[65px]">
                    {!isCollapsed && (
                        <div
                            className="flex items-center gap-2 cursor-pointer group"
                            onClick={() => navigate('/')}
                        >
                            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-600 to-indigo-700 flex items-center justify-center text-white shadow-lg shadow-purple-500/20 group-hover:scale-105 transition-transform">
                                <FileText className="h-5 w-5" />
                            </div>
                            <span className="font-bold text-lg tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70">
                                DocuMate AI
                            </span>
                        </div>
                    )}
                    {isCollapsed && (
                        <Button
                            variant="ghost"
                            size="icon"
                            className="w-8 h-8 mx-auto"
                            onClick={() => navigate('/')}
                        >
                            <Home className="h-5 w-5" />
                        </Button>
                    )}
                    <Button
                        variant="ghost"
                        size="icon"
                        className={cn("h-8 w-8", !isCollapsed && "ml-2")}
                        onClick={() => setIsCollapsed(!isCollapsed)}
                    >
                        {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                    </Button>
                </div>

                {/* Main Actions */}
                <div className="flex-1 overflow-y-auto py-4 px-3 space-y-6">
                    {/* Home Button (Visible when not collapsed or as icon) */}
                    {!isCollapsed && (
                        <Button
                            variant="outline"
                            className="w-full justify-start gap-3 bg-muted/30 border-muted-foreground/10 hover:bg-muted/50"
                            onClick={() => navigate('/')}
                        >
                            <Home className="h-4 w-4" />
                            Return to Dashboard
                        </Button>
                    )}

                    {/* Edit Actions */}
                    <div className="space-y-1">
                        {!isCollapsed && <p className="text-[10px] font-bold text-muted-foreground/60 uppercase tracking-widest px-3 mb-2">Editor</p>}
                        <div className="flex gap-1 px-1">
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={onUndo}
                                        disabled={!canUndo}
                                        className="flex-1 h-10 hover:bg-purple-50 hover:text-purple-600 disabled:opacity-30"
                                    >
                                        <Undo2 className="h-4 w-4" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent side="right">Undo</TooltipContent>
                            </Tooltip>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={onRedo}
                                        disabled={!canRedo}
                                        className="flex-1 h-10 hover:bg-purple-50 hover:text-purple-600 disabled:opacity-30"
                                    >
                                        <Redo2 className="h-4 w-4" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent side="right">Redo</TooltipContent>
                            </Tooltip>
                        </div>
                    </div>

                    {/* Feature Items */}
                    <div className="space-y-1">
                        {!isCollapsed && <p className="text-[10px] font-bold text-muted-foreground/60 uppercase tracking-widest px-3 mb-2">Management</p>}
                        {menuItems.map((item, i) => (
                            <Tooltip key={i} delayDuration={isCollapsed ? 0 : 500}>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        className={cn(
                                            "w-full justify-start gap-3 h-10 px-3 transition-all",
                                            isCollapsed ? "justify-center px-0" : "hover:translate-x-1"
                                        )}
                                        onClick={item.onClick}
                                        disabled={item.loading}
                                    >
                                        {item.loading ? (
                                            <Sparkles className="h-4 w-4 animate-spin text-blue-500" />
                                        ) : (
                                            <item.icon className={cn("h-4 w-4", item.color)} />
                                        )}
                                        {!isCollapsed && <span className="font-medium text-sm">{item.label}</span>}
                                    </Button>
                                </TooltipTrigger>
                                {isCollapsed && <TooltipContent side="right">{item.label}</TooltipContent>}
                            </Tooltip>
                        ))}
                    </div>

                    {/* AI Items */}
                    <div className="space-y-1 pt-2">
                        {!isCollapsed && <p className="text-[10px] font-bold text-muted-foreground/60 uppercase tracking-widest px-3 mb-2">Intelligence</p>}
                        {aiItems.map((item, i) => (
                            <Tooltip key={i} delayDuration={isCollapsed ? 0 : 500}>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        className={cn(
                                            "w-full justify-start gap-3 h-10 px-3 transition-all",
                                            isCollapsed ? "justify-center px-0" : "hover:translate-x-1 hover:bg-purple-50"
                                        )}
                                        onClick={item.onClick}
                                    >
                                        <item.icon className={cn("h-4 w-4", item.color)} />
                                        {!isCollapsed && <span className="font-medium text-sm">{item.label}</span>}
                                    </Button>
                                </TooltipTrigger>
                                {isCollapsed && <TooltipContent side="right">{item.label}</TooltipContent>}
                            </Tooltip>
                        ))}
                    </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t mt-auto">
                    {!isCollapsed ? (
                        <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-xl p-4 text-white shadow-xl relative overflow-hidden group">
                            <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:rotate-12 transition-transform">
                                <Sparkles className="h-12 w-12" />
                            </div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter mb-1">Current Plan</p>
                            <p className="font-bold text-sm">Professional AI</p>
                            <div className="mt-3 w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-purple-400 h-full w-[85%]" />
                            </div>
                            <p className="text-[10px] text-slate-400 mt-2">850 / 1000 AI Credits</p>
                        </div>
                    ) : (
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button variant="ghost" size="icon" className="w-full text-slate-400">
                                    <Settings2 className="h-4 w-4" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side="right">Settings</TooltipContent>
                        </Tooltip>
                    )}
                </div>
            </div>
        </TooltipProvider>
    );
}
