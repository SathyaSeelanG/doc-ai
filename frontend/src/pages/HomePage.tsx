import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, FileText, FileCode, File, Clock, ArrowRight, Loader2, Sparkles, Briefcase, Send, User, LogOut, Settings, ChevronRight, Search } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useDocumentStore } from '@/stores/documentStore';
import { Sidebar, defaultSidebarItems } from '@/components/Sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { getSessionId, addSessionDocument, getSessionDocumentIds, clearSession } from '@/stores/sessionStore';

const templates = [
    {
        id: 'resume',
        title: 'Resume',
        description: 'Professional resume template',
        icon: <Briefcase className="h-6 w-6 text-blue-600" />,
        content: {
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: '[Your Name]' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Contact: email@example.com | (555) 123-4567' }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Professional Summary' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Experienced professional with a track record of...' }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Experience' }] },
                { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Job Title | Company' }] },
                { type: 'paragraph', content: [{ type: 'text', text: '• Key achievement or responsibility' }] },
            ]
        }
    },
    {
        id: 'cover-letter',
        title: 'Cover Letter',
        description: 'Persuasive cover letter',
        icon: <FileText className="h-6 w-6 text-indigo-500" />,
        content: {
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Cover Letter' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Dear Hiring Manager,' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'I am writing to express my interest in...' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Sincerely,' }] },
                { type: 'paragraph', content: [{ type: 'text', text: '[Your Name]' }] },
            ]
        }
    },
    {
        id: 'blog',
        title: 'Blog Post',
        description: 'SEO-ready blog article',
        icon: <FileCode className="h-6 w-6 text-green-500" />,
        content: {
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Blog Post Title' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Introduction...' }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Key Takeaway' }] },
            ]
        }
    },
    {
        id: 'business-plan',
        title: 'Business Plan',
        description: 'Comprehensive business strategy',
        icon: <File className="h-6 w-6 text-purple-600" />,
        content: {
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Business Plan' }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Executive Summary' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Overview of your business concept...' }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Market Analysis' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Target market and competitive landscape...' }] },
            ]
        }
    },
    {
        id: 'proposal',
        title: 'Proposal',
        description: 'Professional project proposal',
        icon: <FileText className="h-6 w-6 text-orange-500" />,
        content: {
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Project Proposal' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Introduction to the project...' }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Scope of Work' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Detailed description of deliverables...' }] },
            ]
        }
    },
    {
        id: 'report',
        title: 'Report',
        description: 'Data-driven analysis report',
        icon: <FileCode className="h-6 w-6 text-teal-500" />,
        content: {
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Analysis Report' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Executive summary...' }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Methodology' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Approach and data sources...' }] },
            ]
        }
    },
    {
        id: 'presentation',
        title: 'Presentation',
        description: 'Slide deck content',
        icon: <File className="h-6 w-6 text-pink-500" />,
        content: {
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Presentation Outline' }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Slide 1: Introduction' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Opening statement and agenda...' }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Slide 2: Main Points' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Key findings and recommendations...' }] },
            ]
        }
    },
    {
        id: 'blank',
        title: 'Blank Document',
        description: 'Start from scratch',
        icon: <File className="h-6 w-6 text-gray-400" />,
        content: null
    }
];

export function HomePage() {
    const navigate = useNavigate();
    const { setDocumentJson, setTitle, documentId } = useDocumentStore(); // documentId unused here?
    const [recentDocs, setRecentDocs] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isCreating, setIsCreating] = useState(false);
    const [topic, setTopic] = useState('');

    useEffect(() => {
        loadRecentDocs();
    }, []);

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
                    title: templates.find(t => t.id === templateId)?.title
                });
                docId = response.data?.document_id;

                if (docId) {
                    const template = templates.find(t => t.id === templateId);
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
                // 2. AI Prompt Creation
                const response = await apiClient.createDocument({
                    title: promptInput || 'Untitled Document',
                    prompt: promptInput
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
                            <div className="relative flex gap-2 bg-card p-2 rounded-2xl shadow-2xl border border-white/20">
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
                        </div>
                    </div>

                    {/* Templates */}
                    <div className="space-y-6">
                        <div className="flex items-center justify-between">
                            <div className="space-y-1">
                                <h2 className="text-2xl font-bold text-foreground">Quick Templates</h2>
                                <p className="text-sm text-muted-foreground">Start with a professionally crafted structure</p>
                            </div>
                            <Button variant="ghost" className="gap-2 font-bold text-purple-600 hover:text-purple-700 hover:bg-purple-50">
                                Browse Gallery <ChevronRight className="h-4 w-4" />
                            </Button>
                        </div>
                        <ScrollArea className="w-full whitespace-nowrap pb-4">
                            <div className="flex gap-6">
                                {templates.map((template) => (
                                    <Card
                                        key={template.id}
                                        className={cn(
                                            "w-64 cursor-pointer hover:shadow-2xl transition-all hover:-translate-y-1 border-white/50 bg-card/50 backdrop-blur-md group relative overflow-hidden shrink-0",
                                            isCreating && 'opacity-50 pointer-events-none'
                                        )}
                                        onClick={() => handleCreate(template.id)}
                                    >
                                        <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-purple-500/10 to-transparent blur-2xl group-hover:scale-150 transition-transform duration-500" />
                                        <CardHeader className="p-6 space-y-4">
                                            <div className="p-3 bg-white shadow-sm rounded-xl w-fit group-hover:scale-110 transition-transform">
                                                {template.icon}
                                            </div>
                                            <div className="space-y-1">
                                                <CardTitle className="text-lg font-bold truncate">{template.title}</CardTitle>
                                                <CardDescription className="text-xs line-clamp-2 leading-relaxed">{template.description}</CardDescription>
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
                            <Button variant="outline" size="sm" className="rounded-full gap-2 font-semibold">
                                <Search className="h-3 w-3" /> Search Workspace
                            </Button>
                        </div>

                        <div className="bg-card/40 backdrop-blur-xl rounded-3xl shadow-xl border border-white/40 overflow-hidden">
                            {loading ? (
                                <div className="p-24 flex flex-col items-center justify-center text-muted-foreground gap-4">
                                    <Loader2 className="h-10 w-10 animate-spin text-purple-500" />
                                    <p className="font-bold tracking-widest uppercase text-xs">Accessing Workspace...</p>
                                </div>
                            ) : recentDocs.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left">
                                        <thead>
                                            <tr className="border-b bg-muted/30">
                                                <th className="px-8 py-4 text-xs font-bold text-muted-foreground uppercase tracking-widest">Document</th>
                                                <th className="px-8 py-4 text-xs font-bold text-muted-foreground uppercase tracking-widest">Created</th>
                                                <th className="px-8 py-4 text-xs font-bold text-muted-foreground uppercase tracking-widest">Complexity</th>
                                                <th className="px-8 py-4 text-xs font-bold text-muted-foreground uppercase tracking-widest text-right">Access</th>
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
                                                        <div className="flex items-center gap-2">
                                                            <div className="flex gap-0.5">
                                                                {[1, 2, 3].map(i => (
                                                                    <div key={i} className={cn("h-1.5 w-3 rounded-full", i <= (doc.elements_count > 5 ? 3 : doc.elements_count > 2 ? 2 : 1) ? "bg-purple-500" : "bg-muted")} />
                                                                ))}
                                                            </div>
                                                            <span className="text-xs font-bold text-muted-foreground">{doc.elements_count} Nodes</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-8 py-5 text-right">
                                                        <Button variant="ghost" className="rounded-full hover:bg-purple-600 hover:text-white group-hover:translate-x-1 transition-all">
                                                            Open File
                                                        </Button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="p-32 text-center flex flex-col items-center">
                                    <div className="w-20 h-20 bg-muted/50 rounded-full flex items-center justify-center mb-6">
                                        <File className="h-10 w-10 text-muted-foreground/30" />
                                    </div>
                                    <h3 className="text-2xl font-bold text-foreground">Your workspace is clean</h3>
                                    <p className="text-muted-foreground mt-2 max-w-xs mx-auto">Start a project with the AI assistant or pick a template above to get started.</p>
                                    <Button className="mt-8 gap-2 bg-purple-600 hover:bg-purple-700" onClick={() => handleCreate(undefined, "My first project")}>
                                        <Plus className="h-4 w-4" /> New Document
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
}


