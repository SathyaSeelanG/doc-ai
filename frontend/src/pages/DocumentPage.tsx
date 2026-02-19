import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { DocumentEditor } from '@/components/DocumentEditor';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDocumentStore } from '@/stores/documentStore';
import { useToast } from '@/hooks/use-toast';
import {
    FileText,
    Save,
    Loader2,
    FileCheck,
    ChevronLeft,
    Sparkles,
    CheckCircle2,
    Plus,
    Home,
    FolderOpen,
    History,
    Search,
    User,
    Settings,
    LogOut
} from 'lucide-react';
import { Sidebar, defaultSidebarItems } from '@/components/Sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export default function DocumentPage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const {
        title,
        setTitle,
        documentId,
        loadDocument,
        saveToBackend,
        isSaving,
        ragStatus,
        updateRAGStatus,
        popUndo,
        pushUndo,
        popRedo,
        pushRedo,
        setDocumentJson,
        documentJson,
        undoStack,
        redoStack,
        wordCount,
        characterCount,
        error,
    } = useDocumentStore();

    const { toast } = useToast();

    // Load document from URL ID
    useEffect(() => {
        if (id && id !== documentId) {
            loadDocument(id);
        }
    }, [id, loadDocument, documentId]);

    useEffect(() => {
        if (documentId && ragStatus.status === 'idle') {
            updateRAGStatus();
        }
    }, [documentId]);

    useEffect(() => {
        if (error) {
            toast({
                title: 'Error',
                description: error,
                variant: 'destructive',
            });
        }
    }, [error, toast]);

    const handleSave = async () => {
        await saveToBackend();
        toast({
            title: 'Document saved',
            description: 'Your changes have been saved',
        });
    };

    const handleUndo = () => {
        const previousState = popUndo();
        if (previousState) {
            // Push current state to redo stack before applying undo
            pushRedo(documentJson);
            // Apply previous state without clearing redo stack
            setDocumentJson(previousState, false);
        }
    };

    const handleRedo = () => {
        const nextState = popRedo();
        if (nextState) {
            // Push current state to undo stack before applying redo
            pushUndo(documentJson);
            // Apply next state without clearing redo stack
            setDocumentJson(nextState, false);
        }
    };

    const triggerEvent = (eventName: string) => {
        window.dispatchEvent(new CustomEvent(eventName));
    };

    // Custom sidebar navigation for the editor
    const editorSidebarItems = defaultSidebarItems.map(item => {
        if (item.title === 'AI Assistant') {
            return { ...item, onClick: () => triggerEvent('toggle-ai-sidebar'), href: undefined };
        }
        if (item.title === 'Dashboard') {
            return { ...item, onClick: () => navigate('/'), href: '/' };
        }
        if (item.title === 'New Document') {
            return { ...item, onClick: () => navigate('/'), href: '/' };
        }
        return { ...item, onClick: () => navigate('/'), href: '/' };
    });

    // Custom header for the sidebar (same as homepage)
    const sidebarHeader = ({ compact }: { compact?: boolean }) => (
        <div className={`flex items-center ${compact ? 'justify-center' : 'space-x-3'}`}>
            <div className="bg-gradient-to-br from-purple-600 to-indigo-700 p-2 rounded-xl shadow-lg shadow-purple-500/20 cursor-pointer" onClick={() => navigate('/')}>
                <Sparkles className="h-5 w-5 text-white" />
            </div>
            {!compact && (
                <span className="font-bold text-lg tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70 cursor-pointer" onClick={() => navigate('/')}>
                    DocuMate AI
                </span>
            )}
        </div>
    );

    // Custom footer for the sidebar (same as homepage)
    const sidebarFooter = ({ compact }: { compact?: boolean }) => (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className={`w-full ${compact ? 'justify-center' : 'justify-start'} px-2 py-6 hover:bg-purple-50 group transition-all`}>
                    <Avatar className="h-8 w-8 border-2 border-white shadow-sm group-hover:border-purple-200 transition-all">
                        <AvatarImage src="https://ui-avatars.com/api/?name=John+Doe&background=7c3aed&color=fff" alt="User" />
                        <AvatarFallback>JD</AvatarFallback>
                    </Avatar>
                    {!compact && (
                        <div className="flex flex-col items-start ml-3">
                            <span className="text-sm font-semibold truncate w-32 text-left">John Doe</span>
                            <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">Pro Member</span>
                        </div>
                    )}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56 p-2 rounded-xl border-none shadow-2xl sidebar-glass">
                <DropdownMenuItem className="rounded-lg gap-3 py-2.5" onClick={() => navigate('/')}>
                    <User className="h-4 w-4 text-purple-600" />
                    <span className="font-medium">Account Profile</span>
                </DropdownMenuItem>
                <DropdownMenuItem className="rounded-lg gap-3 py-2.5">
                    <Settings className="h-4 w-4 text-slate-600" />
                    <span className="font-medium">Preferences</span>
                </DropdownMenuItem>
                <DropdownMenuItem className="rounded-lg gap-3 py-2.5 text-red-600 focus:text-red-700 focus:bg-red-50">
                    <LogOut className="h-4 w-4" />
                    <span className="font-medium">Sign Out</span>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );

    return (
        <div className="h-screen flex bg-background overflow-hidden">
            {/* Sidebar (same as Homepage) */}
            <Sidebar
                items={editorSidebarItems}
                header={sidebarHeader}
                footer={sidebarFooter}
            />

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col min-w-0 relative">
                {/* Top Header */}
                <header className="h-[65px] border-b bg-card/10 backdrop-blur-md px-6 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 text-muted-foreground mr-2">
                            <span className="text-xs font-medium uppercase tracking-wider opacity-50">Docs</span>
                            <span className="opacity-30">/</span>
                        </div>
                        <Input
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="max-w-[400px] text-lg font-bold border-none focus-visible:ring-0 px-0 bg-transparent truncate"
                            placeholder="Untitled Document"
                        />
                        <div className="flex items-center gap-2">
                            {isSaving ? (
                                <div className="flex items-center gap-2 text-[10px] text-purple-600 bg-purple-50 px-3 py-1 rounded-full animate-pulse border border-purple-100 font-bold uppercase tracking-wider">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    <span>Syncing...</span>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2 text-[10px] text-slate-400 bg-slate-50 px-3 py-1 rounded-full border border-slate-100 font-bold uppercase tracking-wider opacity-60">
                                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                                    <span>Cloud Saved</span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        {documentId && (
                            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100 dark:bg-emerald-950/20 dark:border-emerald-900/30">
                                <FileCheck className="h-4 w-4" />
                                <span className="text-xs font-semibold">Saved</span>
                            </div>
                        )}
                        <Button
                            variant="default"
                            size="sm"
                            onClick={handleSave}
                            disabled={isSaving || !documentId}
                            className="bg-purple-600 hover:bg-purple-700 shadow-lg shadow-purple-500/25 px-4"
                        >
                            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                            {isSaving ? 'Saving' : 'Save Changes'}
                        </Button>
                    </div>
                </header>

                {/* Editor Surface */}
                <main className="flex-1 overflow-hidden bg-slate-50/50 dark:bg-slate-950/50">
                    <DocumentEditor />
                </main>

                {/* Status bar */}
                <footer className="h-8 border-t bg-card px-4 flex items-center justify-between text-[10px] text-muted-foreground shrink-0 uppercase tracking-widest font-bold">
                    <div className="flex items-center gap-4">
                        <span>DocuMate AI Engine v1.0</span>
                        <span className="opacity-20">|</span>
                        <span className="flex items-center gap-1 text-purple-500">
                            <Sparkles className="h-3 w-3" />
                            RAG Active
                        </span>
                    </div>
                    <div className="flex items-center gap-4">
                        <span>Words: {wordCount.toLocaleString()}</span>
                        <span className="opacity-20">|</span>
                        <span>Characters: {characterCount.toLocaleString()}</span>
                        <span className="opacity-20">|</span>
                        <span>Auto-save enabled</span>
                    </div>
                </footer>
            </div>
        </div>
    );
}

