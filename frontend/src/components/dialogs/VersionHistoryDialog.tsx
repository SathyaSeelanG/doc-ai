
import { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
    Clock,
    RotateCcw,
    Copy,
    Loader2,
    CheckCircle2,
    Calendar,
    ArrowRight,
    X,
    Search,
    Sparkles,
    Undo2
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { apiClient } from '@/lib/api';
import { DocumentVersion } from '@/lib/types';
import { useDocumentStore } from '@/stores/documentStore';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';

import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Page } from '@/extensions/Page'; // Assuming Page is in extensions
// Add other necessary extensions if needed for preview

interface VersionHistoryDialogProps {
    isOpen: boolean;
    onClose: () => void;
}

export function VersionHistoryDialog({ isOpen, onClose }: VersionHistoryDialogProps) {
    const [versions, setVersions] = useState<DocumentVersion[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isPreviewLoading, setIsPreviewLoading] = useState(false);
    const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
    const [selectedVersionDetail, setSelectedVersionDetail] = useState<any>(null);
    const [compareMode, setCompareMode] = useState(false);
    const { documentId, documentJson } = useDocumentStore();

    // Preview Editor
    const previewEditor = useEditor({
        extensions: [
            StarterKit,
            Page
        ],
        content: '',
        editable: false,
        editorProps: {
            attributes: {
                class: 'prose prose-sm focus:outline-none max-w-none preview-page-content',
            },
        },
    });

    // Current State Editor (for comparison)
    const currentEditor = useEditor({
        extensions: [StarterKit, Page],
        content: documentJson || '',
        editable: false,
        editorProps: {
            attributes: {
                class: 'prose prose-sm focus:outline-none max-w-none preview-page-content opacity-60',
            },
        },
    });

    useEffect(() => {
        if (compareMode && currentEditor && documentJson) {
            currentEditor.commands.setContent(documentJson);
        }
    }, [compareMode, currentEditor, documentJson]);

    useEffect(() => {
        if (isOpen && documentId) {
            handleListVersions();
        }
    }, [isOpen, documentId]);

    // Fetch version detail when selected
    useEffect(() => {
        if (selectedVersionId && documentId) {
            handleFetchVersionDetail(selectedVersionId);
        }
    }, [selectedVersionId, documentId]);

    const handleFetchVersionDetail = async (versionId: string) => {
        setIsPreviewLoading(true);
        try {
            const detail = await apiClient.getVersion(documentId!, versionId);
            setSelectedVersionDetail(detail);
            if (previewEditor && detail.elements) {
                // Determine if we need to parse content or use elements
                // Our system stores full HTML in .content and JSON in .elements
                const parsedContent = detail.elements.length > 0 ? detail.elements[0].content : detail.content;
                previewEditor.commands.setContent(parsedContent);
            }
        } catch (error) {
            console.error(error);
            toast.error('Failed to load version details.');
        } finally {
            setIsPreviewLoading(false);
        }
    };

    const handleListVersions = async () => {
        setIsLoading(true);
        try {
            const list = await apiClient.listVersions(documentId!);
            setVersions(list);
            if (list.length > 0) setSelectedVersionId(list[0].id);
        } catch (error) {
            console.error(error);
            toast.error('Failed to load version history.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleRestore = async () => {
        if (!selectedVersionId || !documentId) return;

        try {
            await apiClient.restoreVersion(documentId, selectedVersionId);
            toast.success('Document restored successfully!');
            onClose();
            // In a real app, reload content - here we might need a way to refresh editor content
            window.location.reload();
        } catch (error) {
            console.error(error);
            toast.error('Failed to restore version.');
        }
    };

    const handleCreateVersion = async () => {
        if (!documentId) return;
        try {
            await apiClient.createVersion(documentId);
            toast.success('Snapshot created!');
            handleListVersions();
        } catch (error) {
            toast.error('Failed to create snapshot.');
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-4xl p-0 overflow-hidden border-none shadow-2xl sidebar-glass h-[700px]">
                <div className="flex flex-col h-full">
                    {/* Header */}
                    <div className="p-6 border-b bg-white/40 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="bg-gradient-to-br from-orange-500 to-rose-600 p-2.5 rounded-xl shadow-lg shadow-orange-500/20">
                                <Clock className="h-5 w-5 text-white" />
                            </div>
                            <div>
                                <DialogTitle className="text-xl font-bold tracking-tight">Time Travel Explorer</DialogTitle>
                                <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">
                                    Browse & Restore Snapshots
                                </DialogDescription>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <Button variant="outline" size="sm" onClick={handleCreateVersion} disabled={isLoading} className="rounded-xl border-white bg-white/40 font-bold uppercase tracking-widest text-[10px] h-9">
                                <Copy className="w-3.5 h-3.5 mr-2" />
                                Snapshot Now
                            </Button>
                            <Button variant="ghost" size="icon" onClick={onClose} className="rounded-full h-10 w-10">
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>

                    <div className="flex flex-1 overflow-hidden">
                        {/* Sidebar: Version List */}
                        <div className="w-[300px] border-r bg-slate-50/30 flex flex-col">
                            <div className="p-4 flex items-center justify-between">
                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Chronology</span>
                                <Badge variant="outline" className="text-[10px] font-bold bg-white/50">{versions.length} Saved</Badge>
                            </div>
                            <ScrollArea className="flex-1 px-3">
                                {isLoading ? (
                                    <div className="p-8 flex justify-center">
                                        <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
                                    </div>
                                ) : versions.length === 0 ? (
                                    <div className="p-8 text-center bg-white/40 rounded-2xl border border-dashed">
                                        <p className="text-xs font-bold text-slate-400 italic">No historical traces found</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2 pb-4">
                                        {versions.map((ver) => {
                                            const isActive = selectedVersionId === ver.id;
                                            return (
                                                <div
                                                    key={ver.id}
                                                    onClick={() => setSelectedVersionId(ver.id)}
                                                    className={cn(
                                                        "group relative cursor-pointer rounded-2xl border p-4 transition-all duration-300",
                                                        isActive
                                                            ? "bg-white border-orange-200 shadow-md translate-x-1"
                                                            : "bg-white/40 border-transparent hover:bg-white/60 hover:border-white"
                                                    )}
                                                >
                                                    <div className="flex items-start justify-between mb-2">
                                                        <div className={cn(
                                                            "p-2 rounded-lg",
                                                            isActive ? "bg-orange-50 text-orange-600" : "bg-slate-100 text-slate-400 group-hover:bg-white"
                                                        )}>
                                                            <Calendar className="w-4 h-4" />
                                                        </div>
                                                        <div className="text-right">
                                                            <div className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">
                                                                {new Date(ver.created_at).toLocaleDateString()}
                                                            </div>
                                                            <div className="text-[10px] font-bold text-slate-400/60 uppercase">
                                                                {new Date(ver.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <h4 className={cn("font-bold text-sm truncate", isActive ? "text-slate-800" : "text-slate-500")}>
                                                        {ver.version_number != null ? `Version #${ver.version_number}` : (ver.title || 'Auto-Saved Snapshot')}
                                                    </h4>
                                                    {ver.version_number == null && ver.title && (
                                                        <p className={cn("text-[10px] truncate", isActive ? "text-slate-500" : "text-slate-400")}>
                                                            {ver.title}
                                                        </p>
                                                    )}
                                                    {isActive && <div className="absolute top-1/2 -right-1 translate-y-[-50%] w-2 h-8 bg-orange-500 rounded-full shadow-lg shadow-orange-500/50" />}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </ScrollArea>
                        </div>

                        {/* Main Content: Preview */}
                        <div className="flex-1 flex flex-col bg-slate-50/50 relative overflow-hidden">
                            {selectedVersionId ? (
                                <>
                                    <div className="flex-1 p-8 overflow-auto custom-scrollbar">
                                        <div className={cn("mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12", compareMode ? "max-w-6xl" : "max-w-3xl")}>
                                            <div className={cn("grid gap-6", compareMode ? "grid-cols-2" : "grid-cols-1")}>

                                                {compareMode && (
                                                    <div className="space-y-4">
                                                        <div className="flex items-center gap-2 px-4 py-2 bg-slate-100 rounded-xl border border-slate-200">
                                                            <div className="h-2 w-2 rounded-full bg-slate-400" />
                                                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Current Iteration</span>
                                                        </div>
                                                        <div className="bg-white rounded-[2rem] border border-white shadow-xl p-0 min-h-[600px] relative overflow-hidden">
                                                            <div className="preview-editor-container p-12">
                                                                <EditorContent editor={currentEditor} />
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                <div className="space-y-4">
                                                    {compareMode && (
                                                        <div className="flex items-center gap-2 px-4 py-2 bg-orange-50 rounded-xl border border-orange-100">
                                                            <div className="h-2 w-2 rounded-full bg-orange-500 animate-pulse" />
                                                            <span className="text-[10px] font-black uppercase tracking-widest text-orange-600">Selected Snapshot</span>
                                                        </div>
                                                    )}
                                                    {/* Preview Card */}
                                                    <div className="bg-white rounded-[2rem] border border-white shadow-xl p-0 min-h-[600px] relative group overflow-hidden">
                                                        <div className="absolute top-6 right-6 z-10 opacity-20 group-hover:opacity-100 transition-opacity">
                                                            <Badge variant="outline" className="uppercase tracking-widest font-black text-[9px] px-3 py-1 bg-white/80 backdrop-blur">ReadOnly Mirror</Badge>
                                                        </div>

                                                        {isPreviewLoading ? (
                                                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 backdrop-blur-sm z-20">
                                                                <Loader2 className="h-10 w-10 animate-spin text-orange-500 mb-4" />
                                                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Reconstructing Snapshot...</p>
                                                            </div>
                                                        ) : null}

                                                        <div className="preview-editor-container p-12">
                                                            <EditorContent editor={previewEditor} />
                                                        </div>

                                                        {!isPreviewLoading && !selectedVersionDetail && (
                                                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                                                                <div className="bg-slate-50 p-4 rounded-2xl">
                                                                    <Search className="w-8 h-8 text-slate-300" />
                                                                </div>
                                                                <div className="mt-4 text-center">
                                                                    <p className="text-sm font-bold text-slate-800">Preview Unavailable</p>
                                                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Select a version to reconstruct</p>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action Bar */}
                                    <div className="p-6 border-t bg-white/40 backdrop-blur-md flex items-center justify-between">
                                        <div className="flex items-center gap-4">
                                            <div className="p-3 bg-white rounded-xl shadow-sm border border-slate-100">
                                                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-slate-800">Ready to Restore</p>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Selected version will replace current content</p>
                                            </div>
                                        </div>
                                        <div className="flex gap-3">
                                            <Button
                                                variant={compareMode ? "secondary" : "ghost"}
                                                onClick={() => setCompareMode(!compareMode)}
                                                className={cn("rounded-xl font-bold uppercase tracking-widest text-[10px] h-12 px-6", compareMode && "bg-orange-100 text-orange-700 hover:bg-orange-200 border-orange-200")}
                                            >
                                                <Sparkles className="w-3.5 h-3.5 mr-2" />
                                                {compareMode ? "Exit Comparison" : "Compare with Current"}
                                            </Button>
                                            <Button
                                                onClick={handleRestore}
                                                className="rounded-xl font-bold uppercase tracking-widest text-xs h-12 px-8 bg-gradient-to-r from-orange-600 to-rose-600 hover:from-orange-700 hover:to-rose-700 text-white shadow-lg shadow-orange-500/20"
                                            >
                                                <RotateCcw className="w-4 h-4 mr-2" />
                                                Restore Snapshot
                                                <ArrowRight className="w-4 h-4 ml-2" />
                                            </Button>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="flex-1 flex flex-col items-center justify-center text-center p-12 animate-in fade-in zoom-in-95 duration-700">
                                    <div className="bg-white p-8 rounded-[3rem] shadow-2xl shadow-slate-200 border border-white mb-6">
                                        <Clock className="w-16 h-16 text-slate-200" />
                                    </div>
                                    <h3 className="text-xl font-bold text-slate-800 mb-2">Select a Moment in Time</h3>
                                    <p className="text-sm text-slate-400 max-w-xs mx-auto">
                                        Choose a snapshot from the chronology sidebar to inspect its content and restore your progress.
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
