import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewProps } from '@tiptap/react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell, Legend } from 'recharts';
import React, { useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { BarChart3, Edit3, Trash2, Check, Sparkles } from 'lucide-react';

const COLORS = ['#6366F1', '#8B5CF6', '#EC4899', '#F59E0B', '#10B981', '#3B82F6'];

const ChartComponent = (props: NodeViewProps) => {
    const { node, updateAttributes, selected, deleteNode } = props;
    const { type, data, title } = node.attrs;
    const [isEditing, setIsEditing] = useState(false);
    const [localData, setLocalData] = useState(typeof data === 'string' ? data : JSON.stringify(data, null, 2));

    // Parse data safely
    let chartData = { labels: [], values: [] };
    try {
        chartData = typeof data === 'string' ? JSON.parse(data) : (data || { labels: [], values: [] });
    } catch (e) {
        console.error('Invalid chart data', e);
    }

    // Transform simple format { labels: [], values: [] } to Recharts format
    const labels = chartData.labels || [];
    const values = chartData.values || [];
    const formattedData = labels.map((label: string, index: number) => ({
        name: label,
        value: values[index] || 0,
    }));

    const handleApply = () => {
        try {
            const parsed = JSON.parse(localData);
            updateAttributes({ data: parsed });
            setIsEditing(false);
        } catch (e) {
            toast.error('Invalid JSON data format');
        }
    };

    const renderChart = () => {
        if (!formattedData.length) {
            return (
                <div className="flex flex-col items-center justify-center h-full text-slate-300 gap-2">
                    <BarChart3 size={32} />
                    <span className="text-[10px] font-black uppercase tracking-widest">No data available</span>
                </div>
            );
        }

        switch (type) {
            case 'line':
                return (
                    <LineChart data={formattedData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748B' }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748B' }} />
                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                        <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }} />
                        <Line type="monotone" dataKey="value" stroke="#6366F1" strokeWidth={3} dot={{ r: 4, fill: '#6366F1', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} />
                    </LineChart>
                );
            case 'pie':
                return (
                    <PieChart>
                        <Pie
                            data={formattedData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            cornerRadius={4}
                            dataKey="value"
                        >
                            {formattedData.map((_entry: { name: string; value: number }, index: number) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                        <Legend verticalAlign="bottom" iconType="circle" wrapperStyle={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }} />
                    </PieChart>
                );
            case 'bar':
            default:
                return (
                    <BarChart data={formattedData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748B' }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748B' }} />
                        <Tooltip cursor={{ fill: '#F1F5F9' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                        <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }} />
                        <Bar dataKey="value" fill="#6366F1" radius={[4, 4, 0, 0]}>
                            {formattedData.map((_entry: { name: string; value: number }, index: number) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Bar>
                    </BarChart>
                );
        }
    };

    return (
        <NodeViewWrapper className="block my-8 group/chart">
            <div className={cn(
                "relative overflow-hidden rounded-3xl border transition-all duration-500",
                selected ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-2xl" : "border-slate-200 bg-white/50 hover:border-slate-300"
            )}>
                {/* Header/Controls */}
                <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 bg-slate-50/50 backdrop-blur-sm">
                    <div className="flex items-center gap-2">
                        <div className="h-2 w-2 rounded-full bg-indigo-500 animate-pulse" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-800">
                            {type.toUpperCase()} INSIGHT {title ? `• ${title}` : ''}
                        </span>
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover/chart:opacity-100 transition-opacity">
                        <div className="flex bg-slate-200/50 p-0.5 rounded-lg mr-2">
                            {(['bar', 'line', 'pie'] as const).map((t) => (
                                <button
                                    key={t}
                                    onClick={() => updateAttributes({ type: t })}
                                    className={cn(
                                        "px-2 py-1 rounded-md text-[9px] font-black uppercase transition-all",
                                        type === t ? "bg-white text-indigo-600 shadow-sm" : "text-slate-400 hover:text-slate-600"
                                    )}
                                >
                                    {t}
                                </button>
                            ))}
                        </div>
                        <button
                            onClick={() => setIsEditing(!isEditing)}
                            className={cn(
                                "p-1.5 rounded-lg transition-colors",
                                isEditing ? "bg-indigo-600 text-white" : "hover:bg-slate-200 text-slate-500"
                            )}
                            title="Edit Data"
                        >
                            <Edit3 size={14} />
                        </button>
                        <button
                            onClick={() => deleteNode()}
                            className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-600 transition-colors"
                            title="Remove"
                        >
                            <Trash2 size={14} />
                        </button>
                    </div>
                </div>

                <div className="flex h-[350px]">
                    {/* Data Editor Sidebar */}
                    {isEditing && (
                        <div className="w-80 border-r border-slate-100 bg-slate-50 flex flex-col animate-in slide-in-from-left duration-300">
                            <div className="p-3 border-b border-slate-200/50 bg-white/50 backdrop-blur-sm flex items-center justify-between">
                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Data Structure</span>
                                <div className="flex gap-1">
                                    <button
                                        onClick={handleApply}
                                        className="p-1 px-2 rounded-md bg-indigo-600 text-white text-[9px] font-black uppercase hover:bg-black transition-all flex items-center gap-1"
                                    >
                                        <Check size={10} />
                                        Commit
                                    </button>
                                </div>
                            </div>
                            <textarea
                                value={localData}
                                onChange={(e) => setLocalData(e.target.value)}
                                className="flex-1 p-4 bg-transparent font-mono text-[11px] leading-relaxed focus:outline-none resize-none text-slate-700"
                                placeholder='{"labels": [], "values": []}'
                                autoFocus
                            />
                            <div className="p-3 bg-indigo-50/50 text-[10px] text-indigo-700 font-medium">
                                <div className="flex items-center gap-2 mb-1">
                                    <Sparkles size={12} />
                                    <span>Format Tip</span>
                                </div>
                                Expected: <code className="bg-white/50 px-1 rounded">{"{ \"labels\": [\"A\"], \"values\": [10] }"}</code>
                            </div>
                        </div>
                    )}

                    {/* Preview Area */}
                    <div className="flex-1 overflow-auto bg-white flex flex-col items-center justify-center p-8 relative">
                        <div className="w-full h-full">
                            <ResponsiveContainer>
                                {renderChart()}
                            </ResponsiveContainer>
                        </div>

                        {/* Legend/Hint */}
                        {!isEditing && (
                            <div className="absolute bottom-4 right-4 px-3 py-1.5 rounded-full bg-slate-900/5 backdrop-blur-sm border border-slate-200 text-[9px] font-black text-slate-400 uppercase tracking-widest opacity-0 group-hover/chart:opacity-100 transition-all transform translate-y-2 group-hover/chart:translate-y-0">
                                Click to manually update data
                            </div>
                        )}
                    </div>
                </div>
            </div>
            {selected && (
                <div className="mt-2 text-center animate-in slide-in-from-top-1 duration-300">
                    <input
                        type="text"
                        value={title}
                        onChange={(e) => updateAttributes({ title: e.target.value })}
                        placeholder="Insert chart title..."
                        className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] bg-transparent text-center focus:outline-none w-full placeholder:opacity-50"
                    />
                </div>
            )}
        </NodeViewWrapper>
    );
};

export const ChartExtension = Node.create({
    name: 'chart',
    group: 'block',
    atom: true,

    addAttributes() {
        return {
            type: {
                default: 'bar',
            },
            title: {
                default: '',
            },
            data: {
                default: {
                    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May'],
                    values: [4000, 3000, 2000, 2780, 1890]
                },
                parseHTML: element => {
                    const dataAttr = element.getAttribute('data-chart-data');
                    try {
                        return dataAttr ? JSON.parse(dataAttr) : null;
                    } catch (e) {
                        return null;
                    }
                },
                renderHTML: attributes => {
                    return {
                        'data-chart-data': JSON.stringify(attributes.data),
                    };
                },
            },
        };
    },

    parseHTML() {
        return [
            { tag: 'div[data-type="chart"]' },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'chart' })];
    },

    addNodeView() {
        return ReactNodeViewRenderer(ChartComponent);
    },

    addCommands() {
        return {
            setChart: (options: any = {}) => ({ commands }: { commands: any }) => {
                return commands.insertContent({
                    type: this.name,
                    attrs: options,
                });
            },
        } as any;
    },
});
