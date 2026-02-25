import { useState } from 'react';
import { Editor } from '@tiptap/react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
    FileText,
    FileCode,
    FileType,
    Globe,
    Printer,
    Download,
    Loader2,
    X,
    Check
} from 'lucide-react';
import { toast } from 'sonner';
import { useDocumentStore } from '@/stores/documentStore';
import axios from 'axios';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/types';
import { cn } from '@/lib/utils';

interface ExportDialogProps {
    isOpen: boolean;
    onClose: () => void;
    editor: Editor | null;
}

const EXPORT_FORMATS = [
    { id: 'pdf', name: 'PDF Document', ext: '.pdf', icon: FileType, desc: 'Best for printing and sharing. Preserves layout.' },
    { id: 'docx', name: 'Microsoft Word', ext: '.docx', icon: FileText, desc: 'Editable in Word. Good for collaboration.' },
    { id: 'html', name: 'HTML File', ext: '.html', icon: Globe, desc: 'Web page format. Good for publishing.' },
    { id: 'md', name: 'Markdown', ext: '.md', icon: FileCode, desc: 'Plain text with formatting. Good for developers.' },
    { id: 'txt', name: 'Plain Text', ext: '.txt', icon: FileType, desc: 'Simple text without formatting.' },
];

export function ExportDialog({ isOpen, onClose, editor }: ExportDialogProps) {
    const [format, setFormat] = useState('pdf');
    const [isExporting, setIsExporting] = useState(false);
    const { documentId, pageSettings } = useDocumentStore();

    const handleExport = async () => {
        if (!documentId || !editor) return;

        setIsExporting(true);
        try {
            const html = editor.getHTML();
            const endpoint = `${API_BASE_URL}${API_ENDPOINTS.DOCUMENTS_EXPORT(documentId)}`;

            const response = await axios.post(
                endpoint,
                {
                    format,
                    html,
                    page_size: pageSettings.size.toUpperCase(),
                    margins: pageSettings.margins,
                    header_size: pageSettings.headerSize,
                    footer_size: pageSettings.footerSize
                },
                { responseType: 'blob' }
            );

            // Create download link
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;

            const contentDisposition = response.headers['content-disposition'];
            let filename = `document.${format}`;
            if (contentDisposition) {
                const filenameMatch = contentDisposition.match(/filename=(.+)/);
                if (filenameMatch && filenameMatch.length === 2) {
                    filename = filenameMatch[1].replace(/"/g, '');
                }
            }
            link.setAttribute('download', filename);

            document.body.appendChild(link);
            link.click();
            link.parentNode?.removeChild(link);
            window.URL.revokeObjectURL(url);

            toast.success(`Exporting as ${format.toUpperCase()}...`);
            onClose();
        } catch (error) {
            console.error(error);
            toast.error('Export failed. Please try again.');
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-md p-0 overflow-hidden border-none shadow-2xl sidebar-glass">
                <div className="flex flex-col h-full">
                    {/* Header */}
                    <div className="p-6 border-b bg-white/40 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="bg-gradient-to-br from-blue-500 to-cyan-600 p-2.5 rounded-xl shadow-lg shadow-blue-500/20">
                                <Download className="h-5 w-5 text-white" />
                            </div>
                            <div>
                                <DialogTitle className="text-xl font-bold tracking-tight">Export Suite</DialogTitle>
                                <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">
                                    Finalize & Distribute
                                </DialogDescription>
                            </div>
                        </div>
                        <Button variant="ghost" size="icon" onClick={onClose} className="rounded-full h-10 w-10">
                            <X className="h-4 w-4" />
                        </Button>
                    </div>

                    <div className="p-6">
                        <RadioGroup value={format} onValueChange={setFormat} className="grid grid-cols-1 gap-3">
                            {EXPORT_FORMATS.map((fmt) => {
                                const Icon = fmt.icon;
                                const isActive = format === fmt.id;
                                return (
                                    <div
                                        key={fmt.id}
                                        className={cn(
                                            "relative group cursor-pointer rounded-2xl border transition-all duration-200 p-4",
                                            isActive
                                                ? "bg-white border-blue-200 shadow-md translate-x-1"
                                                : "bg-white/40 border-white/60 hover:bg-white/80"
                                        )}
                                        onClick={() => setFormat(fmt.id)}
                                    >
                                        <div className="flex items-center gap-4">
                                            <div className={cn(
                                                "p-3 rounded-xl transition-all group-hover:scale-110 shadow-sm",
                                                isActive ? "bg-blue-50 text-blue-600" : "bg-slate-100 text-slate-400"
                                            )}>
                                                <Icon className="w-5 h-5" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between">
                                                    <h4 className="font-bold text-sm text-slate-800">{fmt.name}</h4>
                                                    <RadioGroupItem value={fmt.id} id={fmt.id} className="sr-only" />
                                                    {isActive && <Check className="h-4 w-4 text-blue-500 animate-in zoom-in" />}
                                                </div>
                                                <p className="text-[10px] uppercase font-bold tracking-tight text-muted-foreground/60 mt-0.5">
                                                    {fmt.desc}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </RadioGroup>
                    </div>

                    <div className="p-6 border-t bg-white/40 backdrop-blur-md">
                        <div className="flex flex-col sm:flex-row gap-3">
                            <Button variant="ghost" onClick={() => window.print()} className="rounded-xl font-bold uppercase tracking-widest text-xs h-12 gap-2 text-muted-foreground hover:bg-slate-100">
                                <Printer className="w-4 h-4" />
                                Print / PDF
                            </Button>
                            <div className="flex-1" />
                            <div className="flex gap-3">
                                <Button variant="outline" onClick={onClose} className="rounded-xl font-bold uppercase tracking-widest text-xs h-12 px-6 border-white bg-white/40">
                                    Cancel
                                </Button>
                                <Button
                                    onClick={handleExport}
                                    disabled={isExporting}
                                    className="rounded-xl font-bold uppercase tracking-widest text-xs h-12 px-8 bg-gradient-to-r from-blue-600 to-cyan-700 hover:from-blue-700 hover:to-cyan-800 text-white shadow-lg shadow-blue-500/20"
                                >
                                    {isExporting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                            Bundling...
                                        </>
                                    ) : (
                                        <>
                                            Export Assets <Download className="w-4 h-4 ml-2" />
                                        </>
                                    )}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
