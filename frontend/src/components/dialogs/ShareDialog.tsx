
import { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Link,
    QrCode,
    Share2,
    Copy,
    Check,
    X,
    Loader2
} from 'lucide-react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { apiClient } from '@/lib/api';
import { toast } from 'sonner';
import { useDocumentStore } from '@/stores/documentStore';

interface ShareDialogProps {
    isOpen: boolean;
    onClose: () => void;
}

export function ShareDialog({ isOpen, onClose }: ShareDialogProps) {
    const { documentId } = useDocumentStore();
    const [link, setLink] = useState('');
    const [qrCode, setQrCode] = useState('');
    const [copied, setCopied] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const handleShare = async () => {
        if (!documentId) return;
        setIsLoading(true);
        try {
            const data = await apiClient.shareDocument(documentId);
            setLink(data.link);
            setQrCode(data.qr_code);
        } catch (error) {
            console.error(error);
            toast.error('Failed to generate sharing link.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleCopy = () => {
        if (!link) return;
        navigator.clipboard.writeText(link);
        setCopied(true);
        toast.success('Link copied to clipboard!');
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-md p-0 overflow-hidden border-none shadow-2xl sidebar-glass">
                <div className="flex flex-col h-full">
                    {/* Header */}
                    <div className="p-6 border-b bg-white/40 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="bg-gradient-to-br from-emerald-500 to-teal-600 p-2.5 rounded-xl shadow-lg shadow-emerald-500/20">
                                <Share2 className="h-5 w-5 text-white" />
                            </div>
                            <div>
                                <DialogTitle className="text-xl font-bold tracking-tight">Access Control</DialogTitle>
                                <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">
                                    Collaborate & Share
                                </DialogDescription>
                            </div>
                        </div>
                        <Button variant="ghost" size="icon" onClick={onClose} className="rounded-full h-10 w-10">
                            <X className="h-4 w-4" />
                        </Button>
                    </div>

                    <div className="p-8 space-y-6">
                        {!link ? (
                            <div className="flex flex-col items-center justify-center p-12 bg-white/40 border-2 border-dashed border-emerald-100 rounded-3xl animate-in fade-in zoom-in-95 duration-500">
                                <Share2 className="w-16 h-16 text-emerald-200 mb-6" />
                                <div className="text-center mb-8">
                                    <h3 className="text-lg font-bold text-slate-800">Generate Secure Link</h3>
                                    <p className="text-sm text-muted-foreground font-medium">Create a public URL for this document</p>
                                </div>
                                <Button
                                    onClick={handleShare}
                                    disabled={isLoading}
                                    className="rounded-2xl h-14 px-10 font-bold uppercase tracking-[0.15em] text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-xl shadow-emerald-500/20 active:scale-95 transition-all"
                                >
                                    {isLoading ? (
                                        <div className="flex items-center gap-3">
                                            <Loader2 className="w-5 h-5 animate-spin" />
                                            Authenticating...
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-3">
                                            <Link className="w-5 h-5" />
                                            Initialize Share
                                        </div>
                                    )}
                                </Button>
                            </div>
                        ) : (
                            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                <div className="space-y-4">
                                    <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground ml-1">Document URL</Label>
                                    <div className="flex gap-3">
                                        <Input
                                            value={link}
                                            readOnly
                                            className="h-12 rounded-xl border-white bg-white/60 focus-visible:ring-emerald-500 shadow-sm font-mono text-xs overflow-hidden text-ellipsis"
                                        />
                                        <Button
                                            size="icon"
                                            variant="outline"
                                            onClick={handleCopy}
                                            className={cn(
                                                "h-12 w-12 rounded-xl border-white shrink-0 transition-all",
                                                copied ? "bg-emerald-50 text-emerald-600 border-emerald-200" : "bg-white/60 hover:bg-white"
                                            )}
                                        >
                                            {copied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5 text-muted-foreground" />}
                                        </Button>
                                    </div>
                                </div>

                                {qrCode && (
                                    <div className="flex flex-col items-center gap-4">
                                        <div className="p-6 bg-white rounded-[2rem] border-4 border-white shadow-2xl group relative overflow-hidden">
                                            <div className="absolute inset-0 bg-gradient-to-br from-emerald-50/50 to-teal-50/50 opacity-0 group-hover:opacity-100 transition-opacity" />
                                            <img
                                                src={`data:image/png;base64,${qrCode}`}
                                                alt="QR Code"
                                                className="w-44 h-44 object-contain relative z-10 animate-in zoom-in duration-700"
                                            />
                                        </div>
                                        <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase tracking-widest border border-emerald-100">
                                            <QrCode className="h-3 w-3" /> Scan for Mobile Access
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="p-6 border-t bg-white/40 backdrop-blur-md flex items-center justify-center">
                        <Button
                            variant="ghost"
                            onClick={onClose}
                            className="w-full rounded-xl font-bold uppercase tracking-widest text-xs h-12 text-muted-foreground hover:bg-white/80"
                        >
                            Done
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
