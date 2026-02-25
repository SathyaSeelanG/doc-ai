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

    const isPortrait = pageSettings.orientation === 'portrait';

    const presetLayouts = [
        { id: 'normal', name: 'Normal', margins: { top: 25.4, bottom: 25.4, left: 25.4, right: 25.4 }, icon: Maximize2 },
        { id: 'narrow', name: 'Narrow', margins: { top: 12.7, bottom: 12.7, left: 12.7, right: 12.7 }, icon: MoveVertical },
        { id: 'wide', name: 'Wide', margins: { top: 25.4, bottom: 25.4, left: 50.8, right: 50.8 }, icon: MoveHorizontal }
    ];

    const applyPreset = (margins: PageSettings['margins']) => {
        setPageSettings({ margins });
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[800px] p-0 overflow-hidden border-none shadow-2xl sidebar-glass">
                <div className="flex h-[600px]">
                    {/* Settings Side */}
                    <div className="flex-1 p-8 space-y-8 overflow-y-auto bg-white/40">
                        <div className="space-y-1">
                            <DialogHeader>
                                <DialogTitle className="text-2xl font-bold tracking-tight flex items-center gap-2">
                                    <Settings2 className="h-5 w-5 text-purple-600" />
                                    Page Layout
                                </DialogTitle>
                                <DialogDescription className="text-xs font-medium uppercase tracking-widest text-muted-foreground/60">
                                    Configure document dimensions & presets
                                </DialogDescription>
                            </DialogHeader>
                        </div>

                        <div className="space-y-6">
                            {/* Preset Row */}
                            <div className="space-y-3">
                                <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground ml-1">Layout Presets</Label>
                                <div className="grid grid-cols-3 gap-3">
                                    {presetLayouts.map(preset => (
                                        <button
                                            key={preset.id}
                                            onClick={() => applyPreset(preset.margins)}
                                            className={cn(
                                                "flex flex-col items-center gap-2 p-3 rounded-xl border transition-all hover:bg-white active:scale-95",
                                                JSON.stringify(pageSettings.margins) === JSON.stringify(preset.margins)
                                                    ? "bg-white border-purple-200 shadow-sm ring-1 ring-purple-100"
                                                    : "bg-transparent border-white/40 opacity-70 hover:opacity-100"
                                            )}
                                        >
                                            <div className="p-2 rounded-lg bg-slate-50 text-slate-600 group-hover:bg-purple-50 group-hover:text-purple-600 transition-colors">
                                                <preset.icon className="h-4 w-4" />
                                            </div>
                                            <span className="text-[10px] font-bold uppercase tracking-tighter">{preset.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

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
                                    <Label className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground">Custom Margins (mm)</Label>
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
                                <Label className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground ml-1">Dynamic Regions (mm)</Label>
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

                        <div className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] absolute top-8">Live Layout Preview</div>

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
                                    className="absolute top-0 left-0 right-0 bg-indigo-500/20 border-b border-dashed border-indigo-500/30 flex items-center justify-center"
                                    style={{ height: `${(pageSettings.headerSize || 15) * 0.4}px` }}
                                >
                                    <span className="text-[6px] text-indigo-500/50 font-black uppercase">Header</span>
                                </div>
                                {/* Footer Indicator */}
                                <div
                                    className="absolute bottom-0 left-0 right-0 bg-indigo-500/20 border-t border-dashed border-indigo-500/30 flex items-center justify-center"
                                    style={{ height: `${(pageSettings.footerSize || 15) * 0.4}px` }}
                                >
                                    <span className="text-[6px] text-indigo-500/50 font-black uppercase">Footer</span>
                                </div>

                                {/* Mock Content Lines */}
                                <div className="p-2 space-y-1.5 opacity-20 mt-4 overflow-hidden">
                                    <div className="h-1 bg-slate-400 w-full rounded" />
                                    <div className="h-1 bg-slate-400 w-full rounded" />
                                    <div className="h-1 bg-slate-400 w-4/5 rounded" />
                                    <div className="h-1 bg-slate-400 w-full rounded" />
                                    <div className="h-1 bg-slate-400 w-3/4 rounded" />
                                    <div className="h-1 bg-slate-400 w-full rounded" />
                                    <div className="h-1 bg-slate-400 w-5/6 rounded" />
                                </div>
                            </div>
                        </div>

                        <div className="absolute bottom-8 text-[10px] font-mono text-white/30 flex flex-col items-center gap-1">
                            <div className="flex items-center gap-3">
                                <span>{pageSettings.size.toUpperCase()}</span>
                                <span className="opacity-20">|</span>
                                <span>{pageSettings.orientation.toUpperCase()}</span>
                            </div>
                            <span className="text-[8px] opacity-20">Unit: Millimeters (mm)</span>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
