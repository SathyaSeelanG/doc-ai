import { useDocumentStore, PageSettings } from '@/stores/documentStore';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { Layout, Maximize2, MoveVertical, MoveHorizontal, FileText, Settings2 } from 'lucide-react';

interface PageSetupDialogProps {
    isOpen: boolean;
    onClose: () => void;
}

export function PageSetupDialog({ isOpen, onClose }: PageSetupDialogProps) {
    const { pageSettings, setPageSettings } = useDocumentStore();

    const handleSizeChange = (value: string) => {
        setPageSettings({ size: value as PageSettings['size'] });
    }

    const handleOrientationChange = (value: string) => {
        setPageSettings({ orientation: value as PageSettings['orientation'] });
    }

    const handleMarginChange = (key: keyof PageSettings['margins'], value: string) => {
        const numValue = parseFloat(value) || 0;
        setPageSettings({
            margins: {
                ...pageSettings.margins,
                [key]: numValue
            }
        });
    }

    const handleDimensionChange = (key: 'headerSize' | 'footerSize', value: string) => {
        const numValue = parseFloat(value) || 0;
        setPageSettings({ [key]: numValue });
    }

    // Calculate aspect ratio for preview
    const isPortrait = pageSettings.orientation === 'portrait';
    const isA4 = pageSettings.size === 'a4';

    // Base dimensions for preview (container is roughly 200px)
    const previewScale = 0.5;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[700px] p-0 overflow-hidden border-none shadow-2xl sidebar-glass">
                <div className="flex h-[550px]">
                    {/* Settings Side */}
                    <div className="flex-1 p-8 space-y-8 overflow-y-auto bg-white/40">
                        <div className="space-y-1">
                            <DialogHeader>
                                <DialogTitle className="text-2xl font-bold tracking-tight flex items-center gap-2">
                                    <Settings2 className="h-5 w-5 text-purple-600" />
                                    Page Layout
                                </DialogTitle>
                                <DialogDescription className="text-xs font-medium uppercase tracking-widest text-muted-foreground/60">
                                    Configure document dimensions
                                </DialogDescription>
                            </DialogHeader>
                        </div>

                        <div className="space-y-6">
                            {/* Format Row */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground ml-1">Page Size</Label>
                                    <Select value={pageSettings.size} onValueChange={handleSizeChange}>
                                        <SelectTrigger className="rounded-xl border-white/50 bg-white shadow-sm ring-offset-purple-50 focus:ring-purple-500">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="rounded-xl border-none shadow-xl sidebar-glass">
                                            <SelectItem value="a4" className="rounded-lg">A4 Standard</SelectItem>
                                            <SelectItem value="letter" className="rounded-lg">US Letter</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground ml-1">Orientation</Label>
                                    <Select value={pageSettings.orientation} onValueChange={handleOrientationChange}>
                                        <SelectTrigger className="rounded-xl border-white/50 bg-white shadow-sm ring-offset-purple-50 focus:ring-purple-500">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="rounded-xl border-none shadow-xl sidebar-glass">
                                            <SelectItem value="portrait" className="rounded-lg">
                                                <div className="flex items-center gap-2">
                                                    <MoveVertical className="h-3.5 w-3.5 text-purple-600" /> Portrait
                                                </div>
                                            </SelectItem>
                                            <SelectItem value="landscape" className="rounded-lg">
                                                <div className="flex items-center gap-2">
                                                    <MoveHorizontal className="h-3.5 w-3.5 text-blue-600" /> Landscape
                                                </div>
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            {/* Margins */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-between ml-1">
                                    <Label className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground">Margins (mm)</Label>
                                    <Layout className="h-3 w-3 text-muted-foreground/40" />
                                </div>
                                <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                                    {[
                                        { id: 'top', label: 'Top' },
                                        { id: 'bottom', label: 'Bottom' },
                                        { id: 'left', label: 'Left' },
                                        { id: 'right', label: 'Right' }
                                    ].map(margin => (
                                        <div key={margin.id} className="relative group">
                                            <Input
                                                type="number"
                                                className="h-10 pl-12 rounded-xl border-white/50 bg-white shadow-sm ring-offset-purple-50 focus:ring-purple-500 font-bold text-sm"
                                                value={pageSettings.margins[margin.id as keyof typeof pageSettings.margins]}
                                                onChange={(e) => handleMarginChange(margin.id as any, e.target.value)}
                                            />
                                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[10px] font-bold uppercase tracking-tighter text-muted-foreground/60 transition-colors group-focus-within:text-purple-600">
                                                {margin.label}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Elements */}
                            <div className="space-y-4 pt-4 border-t border-white/40">
                                <Label className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground ml-1">Components (mm)</Label>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="relative group">
                                        <Input
                                            type="number"
                                            className="h-10 pl-16 rounded-xl border-white/50 bg-white shadow-sm ring-offset-purple-50 focus:ring-purple-500 font-bold text-sm"
                                            value={pageSettings.headerSize || 15}
                                            onChange={(e) => handleDimensionChange('headerSize', e.target.value)}
                                        />
                                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[10px] font-bold uppercase tracking-tighter text-muted-foreground/60 transition-colors group-focus-within:text-purple-600">
                                            Header
                                        </span>
                                    </div>
                                    <div className="relative group">
                                        <Input
                                            type="number"
                                            className="h-10 pl-16 rounded-xl border-white/50 bg-white shadow-sm ring-offset-purple-50 focus:ring-purple-500 font-bold text-sm"
                                            value={pageSettings.footerSize || 15}
                                            onChange={(e) => handleDimensionChange('footerSize', e.target.value)}
                                        />
                                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[10px] font-bold uppercase tracking-tighter text-muted-foreground/60 transition-colors group-focus-within:text-purple-600">
                                            Footer
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Preview Side */}
                    <div className="w-[300px] bg-slate-900 flex flex-col items-center justify-center p-8 relative overflow-hidden group">
                        {/* Background grid */}
                        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:20px_20px]" />

                        <div className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] absolute top-8">Live Preview</div>

                        {/* Paper Representation */}
                        <div
                            className={cn(
                                "bg-white shadow-[0_20px_60px_-15px_rgba(0,0,0,0.5)] transition-all duration-500 relative ring-1 ring-white/20",
                                isPortrait ? "w-[160px] h-[220px]" : "w-[220px] h-[160px]"
                            )}
                            style={{ borderRadius: '4px' }}
                        >
                            {/* Margin Overlay */}
                            <div
                                className="absolute inset-0 border border-purple-400/20 bg-purple-400/5 transition-all duration-300"
                                style={{
                                    margin: `${pageSettings.margins.top * 0.4}px ${pageSettings.margins.right * 0.4}px ${pageSettings.margins.bottom * 0.4}px ${pageSettings.margins.left * 0.4}px`
                                }}
                            >
                                {/* Header Indicator */}
                                <div
                                    className="absolute top-0 left-0 right-0 bg-purple-500/10 border-b border-purple-500/20"
                                    style={{ height: `${(pageSettings.headerSize || 15) * 0.4}px` }}
                                />
                                {/* Footer Indicator */}
                                <div
                                    className="absolute bottom-0 left-0 right-0 bg-purple-500/10 border-t border-purple-500/20"
                                    style={{ height: `${(pageSettings.footerSize || 15) * 0.4}px` }}
                                />

                                {/* Mock Content Lines */}
                                <div className="p-2 space-y-1.5 opacity-20 mt-4">
                                    <div className="h-1 bg-slate-400 w-full rounded" />
                                    <div className="h-1 bg-slate-400 w-full rounded" />
                                    <div className="h-1 bg-slate-400 w-4/5 rounded" />
                                    <div className="h-1 bg-slate-400 w-full rounded" />
                                    <div className="h-1 bg-slate-400 w-3/4 rounded" />
                                </div>
                            </div>
                        </div>

                        <div className="absolute bottom-8 text-[10px] font-mono text-white/30 flex items-center gap-4">
                            <span>{pageSettings.size.toUpperCase()}</span>
                            <span className="opacity-20">|</span>
                            <span>{pageSettings.orientation.toUpperCase()}</span>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
