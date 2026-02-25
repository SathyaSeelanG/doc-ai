import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { DocumentEditor } from '@/components/editor/DocumentEditor';
import { EditorErrorBoundary } from '@/components/editor/EditorErrorBoundary';
import { Button } from '@/components/ui/button';
import { useDocumentStore } from '@/stores/documentStore';
import { useEditorStore } from '@/stores/editorStore';
import { useToast } from '@/hooks/use-toast';
import {
    Save,
    Loader2,
    Sparkles,
    User,
    Settings,
    LogOut,
    Undo2,
    Redo2,
    PanelTop,
    Printer,
    Search,
    BookOpen,
} from 'lucide-react';
import { Sidebar, defaultSidebarItems } from '@/components/layout/Sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

import { PlannerSidebar } from '@/components/planner/PlannerSidebar';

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
    const { toggleSidebar, toggleToolbar, toggleOutline, setCommandPaletteOpen } = useEditorStore();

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

    // Custom sidebar navigation for the editor
    const editorSidebarItems = defaultSidebarItems.map(item => {
        if (item.title === 'AI Assistant') {
            return { ...item, onClick: () => toggleSidebar(), href: undefined };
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
                <header className="h-11 border-b bg-card/10 backdrop-blur-md px-4 flex items-center gap-2 shrink-0">
                    {/* Left: undo/redo + breadcrumb + title */}
                    <Button variant="ghost" size="icon" onClick={handleUndo} disabled={undoStack.length === 0}
                        className="h-7 w-7 shrink-0 hover:bg-muted" title="Undo">
                        <Undo2 className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={handleRedo} disabled={redoStack.length === 0}
                        className="h-7 w-7 shrink-0 hover:bg-muted" title="Redo">
                        <Redo2 className="h-3.5 w-3.5" />
                    </Button>

                    <span className="text-muted-foreground/30 text-xs shrink-0">|</span>

                    <div className="flex items-center gap-1 flex-1 min-w-0 overflow-hidden">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/40 shrink-0">Docs</span>
                        <span className="text-muted-foreground/30 text-xs shrink-0">/</span>
                        <input
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="flex-1 min-w-0 text-sm font-semibold bg-transparent border-none outline-none truncate text-foreground placeholder:text-muted-foreground/50"
                            placeholder="Untitled Document"
                        />
                        {isSaving && <Loader2 className="h-3 w-3 animate-spin text-purple-500 shrink-0" />}
                    </div>

                    {/* Right: toolbar toggle + AI + save */}
                    <div className="flex items-center gap-1 shrink-0">
                        <Button variant="ghost" size="icon"
                            onClick={() => setCommandPaletteOpen(true)}
                            className="h-7 w-7 hover:bg-slate-50" title="Command Palette (Ctrl+K)">
                            <Search className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon"
                            onClick={() => toggleOutline()}
                            className="h-7 w-7 hover:bg-slate-50" title="Document Outline">
                            <BookOpen className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon"
                            onClick={() => toggleToolbar()}
                            className="h-7 w-7 hover:bg-muted/60" title="Toggle toolbar">
                            <PanelTop className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon"
                            onClick={() => toggleSidebar()}
                            className="h-7 w-7 hover:bg-indigo-50 hover:text-indigo-600" title="AI Co-Pilot">
                            <Sparkles className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon"
                            onClick={() => window.print()}
                            className="h-7 w-7 hover:bg-slate-50 hover:text-slate-600" title="Print">
                            <Printer className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon"
                            onClick={handleSave}
                            disabled={isSaving || !documentId}
                            className="h-7 w-7 hover:bg-purple-50 hover:text-purple-600 disabled:opacity-40" title="Save">
                            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                        </Button>
                    </div>
                </header>

                {/* Editor Surface */}
                <main className="flex-1 overflow-hidden bg-slate-50/50 dark:bg-slate-950/50 flex">
                    <EditorErrorBoundary label="Editor">
                        <DocumentEditor />
                    </EditorErrorBoundary>
                    <PlannerSidebar />
                </main>


            </div>
        </div>
    );
}

