import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, FileText, File, Clock, ArrowRight, Loader2, Sparkles, User, LogOut, Search, LayoutGrid, List, Wand2, Trash2, MoreHorizontal, RotateCcw, Check, X, Download, Cpu, Pin } from 'lucide-react';
import { DOCUMENT_TEMPLATES, PROMPT_SUGGESTIONS, getTemplatePreview } from '@/lib/documentTemplates';
import { apiClient } from '@/lib/api';
import type { DocumentListItem, GlobalSearchResult } from '@/lib/types';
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
    const [searchQuery, setSearchQuery] = useState('');
    const [globalActivity, setGlobalActivity] = useState<any[]>([]);
    const [isExporting, setIsExporting] = useState(false);

    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [globalSearchResults, setGlobalSearchResults] = useState<GlobalSearchResult[]>([]);
    const [isGlobalLoading, setIsGlobalLoading] = useState(false);
    const [showGlobalResults, setShowGlobalResults] = useState(false);

    useEffect(() => {
        loadRecentDocs();
        loadGlobalActivity();
        const timer = setInterval(loadGlobalActivity, 30000); // Poll activity every 30s
        return () => clearInterval(timer);
    }, []);

    const loadGlobalActivity = async () => {
        try {
            const activity = await apiClient.getGlobalActivity(8);
            setGlobalActivity(activity);
        } catch (err) {
            console.error('Failed to load activity:', err);
        }
    };

    const toggleSelect = (id: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleBulkDelete = async () => {
        if (!selectedIds.size) return;
        if (!confirm(`Move ${selectedIds.size} documents to trash?`)) return;

        try {
            setLoading(true);
            await Promise.all(Array.from(selectedIds).map(id => apiClient.deleteDocument(id)));
            setSelectedIds(new Set());
            loadRecentDocs();
        } catch (err) {
            console.error('Bulk delete failed:', err);
        } finally {
            setLoading(false);
        }
    };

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

    const handlePin = async (e: React.MouseEvent, docId: string) => {
        e.stopPropagation();
        try {
            await apiClient.pinDocument(docId);
            setRecentDocs(prev => prev.map(d =>
                d.id === docId ? { ...d, is_pinned: !d.is_pinned } : d
            ));
        } catch (error) {
            console.error('Failed to toggle pin:', error);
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

    const handleBulkExport = async () => {
        if (!selectedIds.size) return;
        setIsExporting(true);
        try {
            for (const id of Array.from(selectedIds)) {
                const url = apiClient.getExportUrl(id, 'pdf');
                window.open(url, '_blank');
                await new Promise(r => setTimeout(r, 500));
            }
            setSelectedIds(new Set());
        } catch (err) {
            console.error('Bulk export failed:', err);
        } finally {
            setIsExporting(false);
        }
    };

    const handleGlobalSearch = async () => {
        if (!searchQuery.trim()) {
            setShowGlobalResults(false);
            return;
        }
        setIsGlobalLoading(true);
        setShowGlobalResults(true);
        try {
            const response = await apiClient.globalSearch(searchQuery);
            setGlobalSearchResults(response.results);
        } catch (error) {
            console.error('Global search failed:', error);
        } finally {
            setIsGlobalLoading(false);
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

    const filteredDocs = recentDocs
        .filter(doc =>
            (doc.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
            doc.id.toLowerCase().includes(searchQuery.toLowerCase())
        )
        .sort((a, b) => {
            if (a.is_pinned === b.is_pinned) return 0;
            return a.is_pinned ? -1 : 1;
        });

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
                                <div className="relative flex items-center">
                                    <Input
                                        placeholder="Local filter or Global Neural Search..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleGlobalSearch()}
                                        className="h-9 w-64 pl-9 pr-4 rounded-full bg-white/50 border-purple-200 focus:border-purple-500 focus:ring-purple-500/20 transition-all text-xs font-medium"
                                    />
                                    <Search className="absolute left-3 h-3.5 w-3.5 text-purple-400" />
                                    {searchQuery.trim() && (
                                        <button
                                            onClick={handleGlobalSearch}
                                            className="absolute right-3 p-1 rounded-md hover:bg-purple-100 text-[10px] font-black uppercase text-purple-600 tracking-tighter animate-pulse"
                                        >
                                            Enter ↵
                                        </button>
                                    )}
                                </div>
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

                        {showGlobalResults && (
                            <div className="bg-purple-900/5 backdrop-blur-xl rounded-3xl border border-purple-200/50 overflow-hidden mb-8 animate-in slide-in-from-top-4 duration-500 shadow-2xl">
                                <div className="px-8 py-4 bg-gradient-to-r from-purple-600 to-indigo-600 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="h-6 w-6 rounded-lg bg-white/20 flex items-center justify-center">
                                            <Cpu className="h-3.5 w-3.5 text-white animate-pulse" />
                                        </div>
                                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-white">
                                            Global Neural Results
                                        </h3>
                                    </div>
                                    <button
                                        onClick={() => setShowGlobalResults(false)}
                                        className="h-6 w-6 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-all"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                                <div className="p-3">
                                    {isGlobalLoading ? (
                                        <div className="py-16 flex flex-col items-center justify-center gap-4">
                                            <div className="relative">
                                                <Loader2 className="h-10 w-10 animate-spin text-purple-500" />
                                                <div className="absolute inset-0 flex items-center justify-center">
                                                    <div className="h-4 w-4 rounded-full bg-purple-500/20 animate-ping" />
                                                </div>
                                            </div>
                                            <div className="space-y-1 text-center">
                                                <p className="text-[10px] font-black uppercase tracking-widest text-purple-400">Scanning Knowledge Index...</p>
                                                <p className="text-[8px] font-bold text-slate-400 uppercase tracking-tighter">Aggregating cross-document context</p>
                                            </div>
                                        </div>
                                    ) : globalSearchResults.length === 0 ? (
                                        <div className="py-16 text-center space-y-4">
                                            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto">
                                                <Search className="h-6 w-6 text-slate-300" />
                                            </div>
                                            <p className="text-sm font-bold text-slate-400 italic">No neural matches found across your documents.</p>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 gap-1">
                                            {globalSearchResults.map((result, idx) => (
                                                <div
                                                    key={result.doc_id + idx}
                                                    onClick={() => navigate(`/doc/${result.doc_id}`)}
                                                    className="group flex flex-col gap-3 p-5 rounded-2xl hover:bg-white cursor-pointer transition-all border border-transparent hover:border-purple-100 hover:shadow-xl shadow-purple-500/5"
                                                >
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex items-center gap-3">
                                                            <div className="p-2 bg-purple-50 text-purple-600 rounded-xl group-hover:bg-purple-600 group-hover:text-white transition-all shadow-sm">
                                                                <FileText className="h-4 w-4" />
                                                            </div>
                                                            <div className="flex flex-col">
                                                                <span className="text-sm font-black text-slate-800 uppercase tracking-tight italic group-hover:text-purple-600 transition-colors">
                                                                    {result.title}
                                                                </span>
                                                                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-tighter">#{result.doc_id.slice(0, 8)}</span>
                                                            </div>
                                                        </div>
                                                        <Badge variant="outline" className="h-6 text-[9px] font-black tracking-widest bg-emerald-50 text-emerald-600 border-emerald-100 shadow-sm">
                                                            {Math.round(result.score * 100)}% NEURAL MATCH
                                                        </Badge>
                                                    </div>
                                                    <div className="relative pl-11">
                                                        <div className="absolute left-[1.125rem] top-0 bottom-0 w-0.5 bg-slate-100 group-hover:bg-purple-200 transition-colors" />
                                                        <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed italic pr-4">
                                                            "{result.snippet}"
                                                        </p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        <div className="bg-card/40 backdrop-blur-xl rounded-3xl shadow-xl border border-white/40 overflow-hidden">
                            {loading ? (
                                <div className="p-24 flex flex-col items-center justify-center text-muted-foreground gap-4">
                                    <Loader2 className="h-10 w-10 animate-spin text-purple-500" />
                                    <p className="font-bold tracking-widest uppercase text-xs">Accessing Workspace...</p>
                                </div>
                            ) : filteredDocs.length > 0 ? (
                                viewMode === 'list' ? (
                                    /* ── List View ── */
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left">
                                            <thead>
                                                <tr className="border-b bg-muted/30">
                                                    <th className="pl-8 pr-4 py-4 w-10">
                                                        <div className="flex items-center">
                                                            <div
                                                                className={cn(
                                                                    "w-5 h-5 rounded-md border-2 border-slate-300 flex items-center justify-center cursor-pointer transition-all",
                                                                    selectedIds.size === filteredDocs.length && "bg-purple-600 border-purple-600"
                                                                )}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    if (selectedIds.size === filteredDocs.length) setSelectedIds(new Set());
                                                                    else setSelectedIds(new Set(filteredDocs.map(d => d.id)));
                                                                }}
                                                            >
                                                                {selectedIds.size === filteredDocs.length && <Check className="h-3 w-3 text-white" />}
                                                            </div>
                                                        </div>
                                                    </th>
                                                    <th className="px-4 py-4 text-[10px] font-black text-muted-foreground uppercase tracking-widest">Document</th>
                                                    <th className="px-8 py-4 text-[10px] font-black text-muted-foreground uppercase tracking-widest hidden md:table-cell">Neural Status</th>
                                                    <th className="px-8 py-4 text-[10px] font-black text-muted-foreground uppercase tracking-widest">Metrics</th>
                                                    <th className="px-8 py-4 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-right">Action</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-white/20">
                                                {filteredDocs.map((doc: any) => (
                                                    <tr
                                                        key={doc.id}
                                                        className={cn(
                                                            "group hover:bg-white/50 dark:hover:bg-white/5 cursor-pointer transition-colors border-b last:border-0",
                                                            selectedIds.has(doc.id) && "bg-purple-50/50"
                                                        )}
                                                        onClick={() => navigate(`/doc/${doc.id}`)}
                                                    >
                                                        <td className="pl-8 pr-4 py-5" onClick={(e) => toggleSelect(doc.id, e)}>
                                                            <div
                                                                className={cn(
                                                                    "w-5 h-5 rounded-md border-2 border-slate-200 flex items-center justify-center transition-all group-hover:border-purple-300",
                                                                    selectedIds.has(doc.id) && "bg-purple-600 border-purple-600 hover:bg-purple-700"
                                                                )}
                                                            >
                                                                {selectedIds.has(doc.id) && <Check className="h-3 w-3 text-white" />}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-5">
                                                            <div className="flex items-center gap-4">
                                                                <button
                                                                    onClick={(e) => handlePin(e, doc.id)}
                                                                    className={cn(
                                                                        "transition-colors",
                                                                        doc.is_pinned ? "text-amber-500 hover:text-amber-600" : "text-slate-300 hover:text-slate-400"
                                                                    )}
                                                                >
                                                                    <Pin className={cn("h-4 w-4", doc.is_pinned && "fill-current")} />
                                                                </button>
                                                                <div className="p-2 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-lg text-white shadow-lg shadow-purple-500/20 group-hover:scale-110 transition-transform">
                                                                    <FileText className="h-4 w-4" />
                                                                </div>
                                                                <div className="flex flex-col">
                                                                    <span className="font-bold text-foreground group-hover:text-purple-600 transition-colors line-clamp-1 uppercase tracking-tight italic">{doc.title || 'Untitled'}</span>
                                                                    <div className="flex items-center gap-1.5 mt-0.5">
                                                                        <span className="text-[10px] text-muted-foreground uppercase tracking-tighter">ID: {doc.id.slice(0, 8)}</span>
                                                                        {doc.last_ai_action && (
                                                                            <Badge variant="outline" className="h-4 text-[8px] px-1 bg-indigo-50 text-indigo-600 border-indigo-100 font-black uppercase tracking-widest">
                                                                                ENHANCED
                                                                            </Badge>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-8 py-5 hidden md:table-cell">
                                                            {doc.last_ai_action ? (
                                                                <div className="flex flex-col">
                                                                    <div className="text-[9px] font-black uppercase tracking-widest text-indigo-500 mb-0.5">Last Sequence</div>
                                                                    <div className="text-xs font-bold text-slate-700 truncate max-w-[200px]">"{doc.last_ai_action}"</div>
                                                                </div>
                                                            ) : (
                                                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">Pure Template</span>
                                                            )}
                                                        </td>
                                                        <td className="px-8 py-5">
                                                            <div className="flex flex-col items-start">
                                                                <span className="text-sm font-bold text-slate-700">{doc.elements_count || 0} nodes</span>
                                                                <span className="text-[10px] text-muted-foreground uppercase tracking-tighter">{new Date(doc.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-8 py-5 text-right">
                                                            <Button variant="outline" size="icon" className="h-8 w-8 rounded-full hover:bg-purple-600 hover:text-white transition-all">
                                                                <ArrowRight className="h-4 w-4" />
                                                            </Button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    /* ── Grid View ── */
                                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 p-8">
                                        {filteredDocs.map((doc: any) => (
                                            <div
                                                key={doc.id}
                                                onClick={() => navigate(`/doc/${doc.id}`)}
                                                className={cn(
                                                    "group cursor-pointer rounded-[2rem] border border-border/40 bg-white hover:shadow-2xl hover:-translate-y-1.5 transition-all duration-500 overflow-hidden relative",
                                                    selectedIds.has(doc.id) && "ring-2 ring-purple-500 border-purple-200 shadow-xl shadow-purple-500/10"
                                                )}
                                            >
                                                {/* Selection Checkbox Overlay */}
                                                <div
                                                    className={cn(
                                                        "absolute top-4 left-4 z-40 w-6 h-6 rounded-lg border-2 border-white/80 flex items-center justify-center transition-all duration-300 scale-0 group-hover:scale-100",
                                                        selectedIds.has(doc.id) ? "bg-purple-600 border-purple-600 scale-100 shadow-lg" : "bg-black/20 backdrop-blur-md"
                                                    )}
                                                    onClick={(e) => toggleSelect(doc.id, e)}
                                                >
                                                    {selectedIds.has(doc.id) && <Check className="h-3.5 w-3.5 text-white" />}
                                                </div>

                                                {/* Pin Button for Grid */}
                                                <button
                                                    onClick={(e) => handlePin(e, doc.id)}
                                                    className={cn(
                                                        "absolute top-4 right-4 z-40 p-2 rounded-full backdrop-blur-md transition-all",
                                                        doc.is_pinned ? "bg-amber-500/20 text-amber-500 border border-amber-500/50" : "bg-black/20 text-white/50 border border-white/10 opacity-0 group-hover:opacity-100"
                                                    )}
                                                >
                                                    <Pin className={cn("h-3.5 w-3.5", doc.is_pinned && "fill-current")} />
                                                </button>

                                                {/* Document thumbnail area */}
                                                <div className="h-32 bg-gradient-to-br from-slate-50 to-slate-100/50 flex items-center justify-center border-b border-border/20 relative">
                                                    <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-indigo-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
                                                    <div className="p-3.5 bg-white shadow-xl rounded-2xl text-slate-800 group-hover:scale-110 group-hover:bg-gradient-to-br group-hover:from-purple-500 group-hover:to-indigo-600 group-hover:text-white transition-all duration-500">
                                                        <FileText className="h-7 w-7" />
                                                    </div>
                                                    {doc.last_ai_action && (
                                                        <div className="absolute top-4 right-4 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-indigo-500 text-white text-[8px] font-black uppercase tracking-[0.1em] shadow-lg animate-in fade-in zoom-in">
                                                            <Sparkles className="h-2.5 w-2.5" /> Neural
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="p-5 space-y-4">
                                                    <div className="space-y-1">
                                                        <h3 className="font-black text-xs text-slate-900 group-hover:text-purple-600 transition-colors uppercase tracking-tight italic line-clamp-1">
                                                            {doc.title || 'Untitled'}
                                                        </h3>
                                                        <div className="flex items-center justify-between">
                                                            <div className="flex items-center gap-1.5 text-slate-400">
                                                                <Clock className="h-3.5 w-3.5" />
                                                                <span className="text-[10px] font-black uppercase tracking-tighter">{new Date(doc.updated_at).toLocaleDateString()}</span>
                                                            </div>
                                                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">
                                                                {doc.elements_count || 0} <span className="opacity-40">Nodes</span>
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {doc.last_ai_action && (
                                                        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col gap-1.5">
                                                            <div className="text-[8px] font-black text-purple-400 uppercase tracking-[0.2em]">Neural Trace</div>
                                                            <div className="text-[10px] font-bold text-slate-600 line-clamp-2 italic leading-relaxed">
                                                                "{doc.last_ai_action}"
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-50">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-9 w-9 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                                            onClick={(e) => { e.stopPropagation(); handleDelete(e, doc.id); }}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-9 w-9 rounded-xl text-purple-600 bg-purple-50 hover:bg-purple-100"
                                                        >
                                                            <ArrowRight className="h-4 w-4" />
                                                        </Button>
                                                    </div>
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

                        {/* Recently Deleted Section */}
                        <div className="pt-10">
                            <button
                                onClick={() => { setShowTrash(prev => { if (!prev) loadTrash(); return !prev; }); }}
                                className="inline-flex items-center gap-3 px-4 py-2 rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900 transition-all font-black uppercase tracking-widest text-[9px]"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Archive Vault
                                <Badge variant="secondary" className="ml-1 bg-white text-slate-400 border-none h-4 px-1.5 text-[8px]">{trashedDocs.length}</Badge>
                            </button>
                            {showTrash && (
                                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-in fade-in slide-in-from-top-4 duration-500">
                                    {trashedDocs.length === 0 ? (
                                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-300 p-8 border-2 border-dashed border-slate-100 rounded-2xl text-center">Archive empty</p>
                                    ) : (
                                        trashedDocs.map(doc => (
                                            <div key={doc.id} className="group flex items-center justify-between px-6 py-4 rounded-2xl border border-slate-100 bg-white shadow-sm hover:shadow-md transition-all">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-slate-50 text-slate-300 group-hover:bg-rose-50 group-hover:text-rose-400 transition-colors">
                                                        <Trash2 className="w-4 h-4" />
                                                    </div>
                                                    <div className="flex flex-col min-w-0">
                                                        <span className="text-xs font-black text-slate-600 truncate uppercase tracking-tight">{doc.title || 'Untitled'}</span>
                                                        <span className="text-[8px] font-bold text-slate-300 uppercase tracking-widest">#{doc.id.slice(0, 8)}</span>
                                                    </div>
                                                </div>
                                                <button
                                                    onClick={() => handleRestore(doc.id)}
                                                    className="h-8 w-8 flex items-center justify-center rounded-lg text-purple-600 hover:bg-purple-50 transition-colors"
                                                    title="Restore"
                                                >
                                                    <RotateCcw className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right Sidebar: AI Intelligence Log */}
                    <div className="lg:col-span-1 space-y-8">
                        <div className="bg-slate-900 rounded-[2.5rem] p-8 border border-white/10 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.4)] space-y-8 sticky top-24 overflow-hidden relative">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/10 blur-[80px] -mr-16 -mt-16" />
                            <div className="flex items-center justify-between relative z-10">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white flex items-center gap-2">
                                    <div className="h-2 w-2 rounded-full bg-purple-500 animate-pulse shadow-[0_0_10px_rgba(168,85,247,0.5)]" />
                                    Intelligence Stream
                                </h3>
                                <div className="h-2 w-2 rounded-full bg-green-500 animate-ping" />
                            </div>

                            <ScrollArea className="h-[480px] -mx-4 px-4 relative z-10">
                                <div className="space-y-8 pb-4">
                                    {globalActivity.length === 0 ? (
                                        <div className="py-12 text-center space-y-6 opacity-40">
                                            <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center mx-auto">
                                                <Cpu className="h-8 w-8 text-slate-600" />
                                            </div>
                                            <p className="text-[9px] font-black uppercase tracking-[0.3em] leading-loose text-slate-400">Idle - No neural activity<br />detected in current cycles</p>
                                        </div>
                                    ) : (
                                        globalActivity.map((activity) => (
                                            <div key={activity.id} className="group relative pl-6 border-l border-slate-800 animate-in fade-in slide-in-from-left duration-500">
                                                <div className="absolute left-[-5px] top-0 h-2 w-2 rounded-full bg-slate-700 group-hover:bg-purple-500 transition-colors shadow-[0_0_10px_transparent] group-hover:shadow-purple-500/50" />
                                                <div className="space-y-1.5">
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[8px] font-black uppercase tracking-widest text-slate-500">Cycle Active</span>
                                                        <span className="text-[8px] font-bold text-slate-700">{new Date(activity.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                    </div>
                                                    <p className="text-[10px] font-bold text-white group-hover:text-purple-400 transition-colors leading-relaxed line-clamp-2">
                                                        {activity.command}
                                                    </p>
                                                    <div className="flex items-center justify-between gap-2 mt-2">
                                                        <div className="flex items-center gap-2">
                                                            <div className="h-1 w-1 rounded-full bg-green-500" />
                                                            <span className="text-[8px] font-black uppercase tracking-tighter text-slate-600">Success Opt-In</span>
                                                        </div>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => navigate(`/doc/${activity.doc_id}`)}
                                                            className="h-5 px-2 text-[7px] font-black uppercase tracking-widest text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 rounded-md border border-purple-500/20"
                                                        >
                                                            Jump To <ArrowRight className="h-2 w-2 ml-1" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </ScrollArea>

                            <div className="pt-6 border-t border-white/5 flex flex-col gap-3 relative z-10">
                                <div className="flex items-center justify-between px-2">
                                    <div className="flex gap-1">
                                        {[1, 2, 3].map(i => <div key={i} className="h-1 w-1 rounded-full bg-purple-500/40" />)}
                                    </div>
                                    <span className="text-[8px] font-black text-slate-600 uppercase tracking-[0.2em] animate-pulse">Neural Core Active</span>
                                </div>
                                <Button
                                    variant="ghost"
                                    className="w-full text-[9px] font-black uppercase tracking-[0.2em] text-white bg-white/5 hover:bg-white/10 rounded-2xl h-12 gap-3 transition-all"
                                    onClick={() => navigate('/')}
                                >
                                    Access Global Hub <ArrowRight className="h-3 w-3" />
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Floating Bulk Action Bar */}
                {selectedIds.size > 0 && (
                    <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-8 duration-500">
                        <div className="bg-slate-900 text-white px-6 py-4 rounded-3xl shadow-2xl border border-slate-800 flex items-center gap-6 backdrop-blur-xl bg-opacity-90">
                            <div className="flex items-center gap-3 pr-6 border-r border-slate-700">
                                <div className="bg-purple-500 text-white h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-black">{selectedIds.size}</div>
                                <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Selected</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-white hover:bg-slate-800 gap-2 h-10 px-4 rounded-xl text-xs font-bold uppercase tracking-widest"
                                    onClick={() => setSelectedIds(new Set())}
                                >
                                    <X className="h-4 w-4" /> Cancel
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-rose-400 hover:bg-rose-500/10 gap-2 h-10 px-4 rounded-xl text-xs font-bold uppercase tracking-widest"
                                    onClick={handleBulkDelete}
                                >
                                    <Trash2 className="h-4 w-4" /> Delete
                                </Button>
                                <Button
                                    className="bg-white text-slate-900 hover:bg-slate-100 gap-2 h-10 px-6 rounded-xl text-xs font-bold uppercase tracking-widest shadow-xl"
                                    onClick={handleBulkExport}
                                    disabled={isExporting}
                                >
                                    {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {isExporting ? 'Exporting...' : 'Export All'}
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
            );
}


