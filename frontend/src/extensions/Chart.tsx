import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewProps } from '@tiptap/react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell, Legend } from 'recharts';
import React, { useState } from 'react';

const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff8042', '#0088FE', '#00C49F'];

const ChartComponent = (props: NodeViewProps) => {
    const { node, updateAttributes, selected } = props;
    const { type, data, title } = node.attrs;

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

    const renderChart = () => {
        switch (type) {
            case 'line':
                return (
                    <LineChart data={formattedData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Line type="monotone" dataKey="value" stroke="#8884d8" activeDot={{ r: 8 }} />
                    </LineChart>
                );
            case 'pie':
                return (
                    <PieChart>
                        <Pie
                            data={formattedData}
                            cx="50%"
                            cy="50%"
                            labelLine={false}
                            label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                            outerRadius={80}
                            fill="#8884d8"
                            dataKey="value"
                        >
                            {formattedData.map((_entry: { name: string; value: number }, index: number) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                    </PieChart>
                );
            case 'bar':
            default:
                return (
                    <BarChart data={formattedData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="value" fill="#8884d8">
                            {formattedData.map((_entry: { name: string; value: number }, index: number) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Bar>
                    </BarChart>
                );
        }
    };

    return (
        <NodeViewWrapper className="block my-4 p-4 border rounded-lg bg-card text-card-foreground shadow-sm max-w-2xl mx-auto">
            <div className="text-center font-semibold mb-4">{title || 'Chart'}</div>
            <div style={{ width: '100%', height: 300 }}>
                <ResponsiveContainer>
                    {renderChart()}
                </ResponsiveContainer>
            </div>
            {selected && (
                <div className="mt-2 text-xs text-center text-muted-foreground">
                    Tip: Ask AI to "Update this chart data"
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
                    return dataAttr ? JSON.parse(dataAttr) : null;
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
});
