import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, FileText, File, Clock, ArrowRight, Loader2, Sparkles, User, LogOut, Search, LayoutGrid, List, Wand2, Trash2, MoreHorizontal, RotateCcw } from 'lucide-react';
import { DOCUMENT_TEMPLATES, PROMPT_SUGGESTIONS, getTemplatePreview } from '@/lib/documentTemplates';
import { apiClient } from '@/lib/api';
import type { DocumentListItem } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Sidebar, defaultSidebarItems } from '@/components/layout/Sidebar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { getSessionId, addSessionDocument, getSessionDocumentIds, clearSession } from '@/stores/sessionStore';


export function HomePage() {
    const navigate = useNavigate();
    const [recentDocs, setRecentDocs] = useState<DocumentListItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [isCreating, setIsCreating] = useState(false);
    const [topic, setTopic] = useState('');
    const [selectedModel, setSelectedModel] = useState<string>('gemini-flash');
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
    const [trashedDocs, setTrashedDocs] = useState<DocumentListItem[]>([]);
    const [showTrash, setShowTrash] = useState(false);

    useEffect(() => {
        loadRecentDocs();
    }, []);

    const loadTrash = async () => {
        try {
            const trashed = await apiClient.getTrash();
            setTrashedDocs(trashed || []);
        } catch (error) {
            console.error('Failed to load trash:', error);
        }
    };

    const handleDelete = async (e: React.MouseEvent, docId: string) => {
        e.stopPropagation();
        try {
            await apiClient.deleteDocument(docId);
            setRecentDocs(prev => prev.filter(d => d.id !== docId));
            if (showTrash) loadTrash();
        } catch (error) {
            console.error('Failed to delete document:', error);
        }
    };

    const handleRestore = async (docId: string) => {
        try {
            await apiClient.undeleteDocument(docId);
            setTrashedDocs(prev => prev.filter(d => d.id !== docId));
        } catch (error) {
            console.error('Failed to restore document:', error);
        }
    };

    const loadRecentDocs = async () => {
        try {
            // Fetch all docs from the backend
            const allDocs = await apiClient.listDocuments();

            // Filter to only docs created in this browser session
            const sessionDocIds = getSessionDocumentIds();

            if (sessionDocIds.length === 0) {
                // No session docs yet — show empty state
                setRecentDocs([]);
            } else {
                // Keep order: newest session doc first
                const sessionDocs = sessionDocIds
                    .map(id => (allDocs || []).find((d: any) => d.id === id))
                    .filter(Boolean);
                setRecentDocs(sessionDocs);
            }
        } catch (error) {
            console.error('Failed to load docs:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async (templateId?: string, promptInput?: string) => {
        setIsCreating(true);
        try {
            let docId: string | undefined;

            if (templateId) {
                // 1. Template Creation
                const response = await apiClient.createDocument({
                    title: DOCUMENT_TEMPLATES.find(t => t.id === templateId)?.title
                });
                docId = response.data?.document_id;

                if (docId) {
                    const template = DOCUMENT_TEMPLATES.find(t => t.id === templateId);
                    if (template?.content) {
                        await apiClient.updateDocument(docId, {
                            id: docId,
                            elements: [{
                                id: 'main-content',
                                type: 'container',
                                content: JSON.stringify(template.content),
                                metadata: {},
                                style: {}
                            }],
                            metadata: { title: template.title }
                        });
                    }
                }
            } else {
                // 2. AI Prompt Creation — pass model so backend can route correctly
                const response = await apiClient.createDocument({
                    title: promptInput || 'Untitled Document',
                    prompt: promptInput,
                    model: selectedModel,
                });
                docId = response.data?.document_id;
            }

            if (!docId) throw new Error('Failed to get document ID');

            // ── Tag this doc as belonging to the current session ──
            addSessionDocument(docId);

            // 3. Navigate to editor
            navigate(`/doc/${docId}`);

        } catch (error) {
            console.error('Failed to create document:', error);
            alert('Failed to create document. Please try again.');
        } finally {
            setIsCreating(false);
        }
    };

    // Session info for display
    const sessionId = getSessionId();
    const sessionLabel = `Session ${sessionId.slice(-6).toUpperCase()}`;

    // Custom header for the sidebar
    const sidebarHeader = ({ compact }: { compact?: boolean }) => (
        <div className={`flex items-center ${compact ? 'justify-center' : 'space-x-3'}`}>
            <div className="bg-gradient-to-br from-purple-600 to-indigo-700 p-2 rounded-xl shadow-lg shadow-purple-500/20">
                <Sparkles className="h-5 w-5 text-white" />
            </div>
            {!compact && (
                <span className="font-bold text-lg tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70">
                    DocuMate AI
                </span>
            )}
        </div>
    );

    // Custom footer for the sidebar
    const sidebarFooter = ({ compact }: { compact?: boolean }) => (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className={`w-full ${compact ? 'justify-center' : 'justify-start'} px-2 py-6 hover:bg-purple-50 group transition-all`}>
                    <Avatar className="h-8 w-8 border-2 border-white shadow-sm group-hover:border-purple-200 transition-all">
                        <AvatarFallback className="bg-gradient-to-br from-purple-500 to-indigo-600 text-white text-xs font-bold">
                            {sessionId.slice(-2).toUpperCase()}
                        </AvatarFallback>
                    </Avatar>
                    {!compact && (
                        <div className="flex flex-col items-start ml-3">
                            <span className="text-sm font-semibold truncate w-32 text-left">Guest User</span>
                            <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">{sessionLabel}</span>
                        </div>
                    )}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56 p-2 rounded-xl border-none shadow-2xl sidebar-glass">
                <DropdownMenuItem className="rounded-lg gap-3 py-2.5">
                    <User className="h-4 w-4 text-purple-600" />
                    <div className="flex flex-col">
                        <span className="font-medium">Guest Session</span>
                        <span className="text-[10px] text-muted-foreground">{sessionLabel}</span>
                    </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                    className="rounded-lg gap-3 py-2.5 text-red-600 focus:text-red-700 focus:bg-red-50"
                    onClick={() => {
                        clearSession();
                        window.location.reload();
                    }}
                >
                    <LogOut className="h-4 w-4" />
                    <span className="font-medium">Clear Session</span>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );

    return (
        <div className="flex h-screen overflow-hidden bg-background">
            <Sidebar
                items={defaultSidebarItems}
                header={sidebarHeader}
                footer={sidebarFooter}
            />

            <div className="flex-1 overflow-auto bg-slate-50/30 dark:bg-slate-950/30 relative">
                {/* Abstract Background Elements */}
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-purple-100/40 dark:bg-purple-900/10 blur-3xl rounded-full -translate-y-1/2 translate-x-1/4 pointer-events-none" />
                <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-blue-100/40 dark:bg-blue-900/10 blur-3xl rounded-full translate-y-1/2 -translate-x-1/4 pointer-events-none" />

                <div className="max-w-6xl mx-auto space-y-12 py-12 px-6 relative">

                    {/* Hero Section */}
                    <div className="relative space-y-8 py-10">
                        <div className="space-y-4 text-center">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 text-xs font-bold uppercase tracking-widest leading-none mb-2">
                                <Sparkles className="h-3 w-3" />
                                <span>Powered by Advanced RAG</span>
                            </div>
                            <h1 className="text-5xl font-extrabold tracking-tight text-foreground sm:text-6xl drop-shadow-sm">
                                Write Smarter with <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600">AI Co-pilot</span>
                            </h1>
                            <p className="text-xl text-muted-foreground max-w-2xl mx-auto font-medium">
                                Describe your vision, and watch as DocuMate AI crafts a professional document in seconds.
                            </p>
                        </div>

                        <div className="max-w-2xl mx-auto relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-purple-600 to-blue-600 rounded-2xl blur opacity-25 group-hover:opacity-40 transition duration-1000 group-hover:duration-200"></div>
                            <div className="relative flex flex-col gap-0 bg-card rounded-2xl shadow-2xl border border-white/20 overflow-hidden">
                                {/* Prompt Input Row */}
                                <div className="flex gap-2 p-2">
                                    <Input
                                        placeholder="I need a pitch deck for a new SaaS platform..."
                                        value={topic}
                                        onChange={(e) => setTopic(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleCreate(undefined, topic)}
                                        className="h-14 text-lg border-none focus-visible:ring-0 bg-transparent px-4 font-medium"
                                        disabled={isCreating}
                                    />
                                    <Button
                                        size="lg"
                                        className="h-14 px-8 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold rounded-xl shrink-0 shadow-lg shadow-purple-500/20 active:scale-95 transition-all"
                                        onClick={() => handleCreate(undefined, topic)}
                                        disabled={isCreating || !topic.trim()}
                                    >
                                        {isCreating ? (
                                            <Loader2 className="h-5 w-5 animate-spin" />
                                        ) : (
                                            <div className="flex items-center gap-2">
                                                Generate <ArrowRight className="h-4 w-4" />
                                            </div>
                                        )}
                                    </Button>
                                </div>
                                {/* Model Selector Row */}
                                <div className="flex items-center gap-2 px-4 pb-3 border-t border-border/30 pt-2">
                                    <Sparkles className="h-3.5 w-3.5 text-purple-500 shrink-0" />
                                    <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">AI Model:</span>
                                    <div className="flex gap-1.5 ml-1">
                                        {[
                                            { value: 'gemini-flash', label: '✦ Gemini 2.0 Flash', color: 'text-blue-600 bg-blue-50 border-blue-200 hover:bg-blue-100' },
                                            { value: 'gemini-pro', label: '✦ Gemini Thinking', color: 'text-violet-600 bg-violet-50 border-violet-200 hover:bg-violet-100' },
                                            { value: 'groq', label: '⚡ Groq Llama', color: 'text-emerald-600 bg-emerald-50 border-emerald-200 hover:bg-emerald-100' },
                                        ].map(({ value, label, color }) => (
                                            <button
                                                key={value}
                                                onClick={() => setSelectedModel(value)}
                                                disabled={isCreating}
                                                className={cn(
                                                    'px-2.5 py-1 rounded-full text-[10px] font-bold border transition-all',
                                                    color,
                                                    selectedModel === value
                                                        ? 'ring-2 ring-offset-1 ring-purple-400 shadow-sm scale-105'
                                                        : 'opacity-60 hover:opacity-100'
                                                )}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Prompt Suggestion Chips */}
                        <div className="flex flex-wrap justify-center gap-2 max-w-3xl mx-auto">
                            {PROMPT_SUGGESTIONS.map((suggestion) => (
                                <button
                                    key={suggestion}
                                    onClick={() => setTopic(suggestion)}
                                    disabled={isCreating}
                                    className={cn(
                                        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border",
                                        "bg-card/70 border-border/60 text-muted-foreground",
                                        "hover:bg-purple-50 hover:border-purple-300 hover:text-purple-700",
                                        "dark:hover:bg-purple-900/20 dark:hover:border-purple-700 dark:hover:text-purple-300",
                                        "transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                    )}
                                >
                                    <Wand2 className="h-3 w-3 shrink-0" />
                                    {suggestion}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Templates */}
                    <div className="space-y-6">
                        <div className="flex items-center justify-between">
                            <div className="space-y-1">
                                <h2 className="text-2xl font-bold text-foreground">Quick Templates</h2>
                                <p className="text-sm text-muted-foreground">Start with a professionally crafted structure</p>
                            </div>
                        </div>
                        <ScrollArea className="w-full whitespace-nowrap pb-4">
                            <div className="flex gap-4">
                                {DOCUMENT_TEMPLATES.map((template) => (
                                    <Card
                                        key={template.id}
                                        className={cn(
                                            "w-60 cursor-pointer hover:shadow-2xl transition-all hover:-translate-y-1 border-white/50 bg-card/50 backdrop-blur-md group relative overflow-hidden shrink-0",
                                            isCreating && 'opacity-50 pointer-events-none'
                                        )}
                                        onClick={() => handleCreate(template.id)}
                                    >
                                        <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-purple-500/10 to-transparent blur-2xl group-hover:scale-150 transition-transform duration-500" />
                                        <CardHeader className="p-5 space-y-3">
                                            <div className="p-2.5 bg-white shadow-sm rounded-xl w-fit group-hover:scale-110 transition-transform">
                                                {template.icon}
                                            </div>
                                            <div className="space-y-1">
                                                <CardTitle className="text-base font-bold truncate">{template.title}</CardTitle>
                                                <CardDescription className="text-xs line-clamp-2 leading-relaxed">{template.description}</CardDescription>
                                            </div>
                                            {/* Mini document preview */}
                                            <div className="mt-2 p-2.5 bg-muted/40 rounded-lg border border-border/40 text-[10px] text-muted-foreground leading-relaxed line-clamp-3 font-mono whitespace-normal">
                                                {getTemplatePreview(template)}
                                            </div>
                                        </CardHeader>
                                    </Card>
                                ))}
                            </div>
                        </ScrollArea>
                    </div>

                    {/* Recent Documents */}
                    <div className="space-y-6">
                        <div className="flex items-center justify-between px-2">
                            <div className="space-y-1">
                                <h2 className="text-2xl font-bold text-foreground">Recent Documents</h2>
                                <p className="text-sm text-muted-foreground">Continue where you left off</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                                                size="icon"
                                                className="h-8 w-8"
                                                onClick={() => setViewMode('list')}
                                            >
                                                <List className="h-4 w-4" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>List view</TooltipContent>
                                    </Tooltip>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                                                size="icon"
                                                className="h-8 w-8"
                                                onClick={() => setViewMode('grid')}
                                            >
                                                <LayoutGrid className="h-4 w-4" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>Grid view</TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                                <Button variant="outline" size="sm" className="rounded-full gap-2 font-semibold">
                                    <Search className="h-3 w-3" /> Search
                                </Button>
                                <Button
                                    size="sm"
                                    className="rounded-full gap-1.5 font-semibold bg-purple-600 hover:bg-purple-700 text-white"
                                    onClick={() => handleCreate()}
                                    disabled={isCreating}
                                >
                                    <Plus className="h-3.5 w-3.5" /> New
                                </Button>
                            </div>
                        </div>

                        <div className="bg-card/40 backdrop-blur-xl rounded-3xl shadow-xl border border-white/40 overflow-hidden">
                            {loading ? (
                                <div className="p-24 flex flex-col items-center justify-center text-muted-foreground gap-4">
                                    <Loader2 className="h-10 w-10 animate-spin text-purple-500" />
                                    <p className="font-bold tracking-widest uppercase text-xs">Accessing Workspace...</p>
                                </div>
                            ) : recentDocs.length > 0 ? (
                                viewMode === 'list' ? (
                                    /* ── List View ── */
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left">
                                            <thead>
                                                <tr className="border-b bg-muted/30">
                                                    <th className="px-8 py-4 text-xs font-bold text-muted-foreground uppercase tracking-widest">Document</th>
                                                    <th className="px-8 py-4 text-xs font-bold text-muted-foreground uppercase tracking-widest">Created</th>
                                                    <th className="px-8 py-4 text-xs font-bold text-muted-foreground uppercase tracking-widest">Size</th>
                                                    <th className="px-8 py-4 text-xs font-bold text-muted-foreground uppercase tracking-widest text-right">Action</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-white/20">
                                                {recentDocs.map((doc) => (
                                                    <tr
                                                        key={doc.id}
                                                        className="group hover:bg-white/50 dark:hover:bg-white/5 cursor-pointer transition-colors"
                                                        onClick={() => navigate(`/doc/${doc.id}`)}
                                                    >
                                                        <td className="px-8 py-5">
                                                            <div className="flex items-center gap-4">
                                                                <div className="p-2 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-lg text-white shadow-lg shadow-purple-500/20 group-hover:scale-110 transition-transform">
                                                                    <FileText className="h-4 w-4" />
                                                                </div>
                                                                <div className="flex flex-col">
                                                                    <span className="font-bold text-foreground group-hover:text-purple-600 transition-colors">{doc.title || 'Untitled Document'}</span>
                                                                    <span className="text-[10px] text-muted-foreground uppercase tracking-tighter">ID: {doc.id.slice(0, 8)}</span>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-8 py-5">
                                                            <div className="flex items-center gap-2 text-muted-foreground">
                                                                <Clock className="h-3.5 w-3.5" />
                                                                <span className="text-sm font-medium">{new Date(doc.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-8 py-5">
                                                            <Badge variant="secondary" className="text-xs font-semibold">
                                                                {doc.elements_count ?? 0} nodes
                                                            </Badge>
                                                        </td>
                                                        <td className="px-8 py-5 text-right">
                                                            <Button variant="ghost" size="sm" className="rounded-full hover:bg-purple-600 hover:text-white group-hover:translate-x-1 transition-all">
                                                                Open <ArrowRight className="h-3.5 w-3.5 ml-1" />
                                                            </Button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    /* ── Grid View ── */
                                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-6">
                                        {recentDocs.map((doc) => (
                                            <div
                                                key={doc.id}
                                                onClick={() => navigate(`/doc/${doc.id}`)}
                                                className="group cursor-pointer rounded-2xl border border-border/60 bg-card hover:shadow-xl hover:-translate-y-1 transition-all overflow-hidden"
                                            >
                                                {/* Document thumbnail area */}
                                                <div className="h-28 bg-gradient-to-br from-purple-50 to-indigo-50 dark:from-purple-950/30 dark:to-indigo-950/30 flex items-center justify-center border-b border-border/40 relative">
                                                    <div className="p-3 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl text-white shadow-lg group-hover:scale-110 transition-transform">
                                                        <FileText className="h-6 w-6" />
                                                    </div>
                                                    <button
                                                        onClick={(e) => handleDelete(e, doc.id)}
                                                        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg bg-white/80 hover:bg-red-50 text-slate-400 hover:text-red-500"
                                                        title="Move to Trash"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                                <div className="p-3 space-y-1">
                                                    <p className="font-bold text-sm text-foreground group-hover:text-purple-600 transition-colors truncate">
                                                        {doc.title || 'Untitled Document'}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {new Date(doc.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )
                            ) : (
                                <div className="p-32 text-center flex flex-col items-center">
                                    <div className="w-20 h-20 bg-muted/50 rounded-full flex items-center justify-center mb-6">
                                        <File className="h-10 w-10 text-muted-foreground/30" />
                                    </div>
                                    <h3 className="text-2xl font-bold text-foreground">Your workspace is clean</h3>
                                    <p className="text-muted-foreground mt-2 max-w-xs mx-auto">Start a project with the AI assistant or pick a template above to get started.</p>
                                    <Button className="mt-8 gap-2 bg-purple-600 hover:bg-purple-700" onClick={() => handleCreate(undefined, 'My first project')}>
                                        <Plus className="h-4 w-4" /> New Document
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Recently Deleted Section */}
                    <div className="px-6 pb-8">
                        <button
                            onClick={() => { setShowTrash(prev => { if (!prev) loadTrash(); return !prev; }); }}
                            className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            Recently Deleted
                            <span className="text-[10px] text-muted-foreground/60">({showTrash ? 'hide' : 'show'})</span>
                        </button>
                        {showTrash && (
                            <div className="mt-3 space-y-2">
                                {trashedDocs.length === 0 ? (
                                    <p className="text-xs text-muted-foreground italic">Trash is empty.</p>
                                ) : (
                                    trashedDocs.map(doc => (
                                        <div key={doc.id} className="flex items-center justify-between px-4 py-3 rounded-xl border border-dashed border-border/60 bg-muted/20">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <Trash2 className="w-4 h-4 text-muted-foreground/40 shrink-0" />
                                                <span className="text-sm font-medium text-muted-foreground truncate">{doc.title || 'Untitled Document'}</span>
                                            </div>
                                            <button
                                                onClick={() => handleRestore(doc.id)}
                                                className="flex items-center gap-1.5 text-xs font-bold text-purple-600 hover:text-purple-700 shrink-0 ml-4"
                                            >
                                                <RotateCcw className="w-3.5 h-3.5" />
                                                Restore
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </div>

                </div>
            </div>
        </div>
    );
}


