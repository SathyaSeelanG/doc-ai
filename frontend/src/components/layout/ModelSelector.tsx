interface ModelSelectorProps {
    selectedModel: string;
    onSelect: (model: string) => void;
    activeTab: 'write' | 'chat' | 'activity';
}

export function ModelSelector({ selectedModel, onSelect, activeTab }: ModelSelectorProps) {
    if (activeTab !== 'write') {
        return (
            <div className="flex-1 text-[9px] font-bold text-slate-400 pl-1">
                AI Chat (read-only)
            </div>
        );
    }

    return (
        <select
            value={selectedModel}
            onChange={(e) => onSelect(e.target.value)}
            className="flex-1 min-w-0 h-6 text-[9px] font-bold border-none bg-transparent text-slate-500 cursor-pointer focus:outline-none appearance-none truncate"
            title="Select model"
        >
            <option value="groq">⚡ Groq Llama</option>
            <option value="gemini-flash">✦ Gemini Flash</option>
            <option value="gemini-pro">✦ Gemini Pro</option>
        </select>
    );
}
