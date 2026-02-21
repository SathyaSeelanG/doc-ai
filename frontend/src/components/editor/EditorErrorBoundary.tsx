import React from 'react';
import { useDocumentStore } from '@/stores/documentStore';

interface Props {
    children: React.ReactNode;
    label?: string; // e.g. "Editor" or "AI Sidebar"
}

interface State {
    hasError: boolean;
    errorMessage: string;
}

export class EditorErrorBoundary extends React.Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, errorMessage: '' };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, errorMessage: error.message };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error(`[EditorErrorBoundary] ${this.props.label ?? 'Component'} crashed:`, error, info);
    }

    handleReload = () => {
        this.setState({ hasError: false, errorMessage: '' });
    };

    handleDownloadDraft = () => {
        try {
            const documentJson = useDocumentStore.getState().documentJson;
            const title = useDocumentStore.getState().title || 'document';
            const blob = new Blob([JSON.stringify(documentJson, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${title.replace(/[^a-z0-9]/gi, '_')}_draft.json`;
            a.click();
            URL.revokeObjectURL(url);
        } catch {
            console.error('Failed to download draft');
        }
    };

    render() {
        if (!this.state.hasError) {
            return this.props.children;
        }

        return (
            <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center">
                <div className="h-14 w-14 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center">
                    <svg className="h-7 w-7 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                            d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                    </svg>
                </div>
                <div className="space-y-1 max-w-sm">
                    <p className="text-sm font-bold text-slate-800">
                        {this.props.label ?? 'Editor'} encountered an error
                    </p>
                    {this.state.errorMessage && (
                        <p className="text-[10px] text-slate-400 font-mono break-all">
                            {this.state.errorMessage}
                        </p>
                    )}
                </div>
                <div className="flex gap-2 flex-wrap justify-center">
                    <button
                        onClick={this.handleReload}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-sm"
                    >
                        Reload {this.props.label ?? 'Editor'}
                    </button>
                    <button
                        onClick={this.handleDownloadDraft}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors shadow-sm"
                    >
                        Download draft as JSON
                    </button>
                </div>
            </div>
        );
    }
}
