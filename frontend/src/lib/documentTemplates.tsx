import React from 'react';
import { Briefcase, FileText, FileCode, File, Scale, Users } from 'lucide-react';

export interface DocumentTemplate {
    id: string;
    title: string;
    description: string;
    icon: React.ReactNode;
    content: object | null;
}

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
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
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Objectives' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Define clear objectives and deliverables...' }] },
            ]
        }
    },
    {
        id: 'nda',
        title: 'NDA',
        description: 'Standard Non-Disclosure Agreement',
        icon: <Scale className="h-6 w-6 text-slate-600" />,
        content: {
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 1, textAlign: 'center' }, content: [{ type: 'text', text: 'NON-DISCLOSURE AGREEMENT' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'This Agreement is entered into as of [Date] by and between [Party A] and [Party B].' }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '1. Confidential Information' }] },
                { type: 'paragraph', content: [{ type: 'text', text: "The receiving party agrees to protect the confidentiality of the disclosing party's proprietary information." }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '2. Term' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'This agreement shall remain in effect for [Number] years.' }] },
                { type: 'paragraph', attrs: { textAlign: 'center' }, content: [{ type: 'text', text: '__________________________' }] },
                { type: 'paragraph', attrs: { textAlign: 'center' }, content: [{ type: 'text', text: 'Signature' }] },
            ]
        }
    },
    {
        id: 'invoice',
        title: 'Invoice',
        description: 'Professional service invoice',
        icon: <FileText className="h-6 w-6 text-emerald-600" />,
        content: {
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'INVOICE' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Invoice #: INV-001' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Date: [Date]' }] },
                { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Bill To:' }] },
                { type: 'paragraph', content: [{ type: 'text', text: '[Client Name]' }] },
                {
                    type: 'table', content: [
                        {
                            type: 'tableRow', content: [
                                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Item' }] }] },
                                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Quantity' }] }] },
                                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Rate' }] }] },
                                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Amount' }] }] },
                            ]
                        },
                        {
                            type: 'tableRow', content: [
                                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Service A' }] }] },
                                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '1' }] }] },
                                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '$100.00' }] }] },
                                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '$100.00' }] }] },
                            ]
                        }
                    ]
                },
                { type: 'heading', attrs: { level: 3, textAlign: 'right' }, content: [{ type: 'text', text: 'Total: $100.00' }] },
            ]
        }
    },
    {
        id: 'meeting-notes',
        title: 'Meeting Notes',
        description: 'Structured meeting minutes',
        icon: <Users className="h-6 w-6 text-pink-500" />,
        content: {
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Meeting Minutes' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Date: [Date] | Time: [Time]' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Attendees: [List of Attendees]' }] },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Agenda Items' }] },
                {
                    type: 'orderedList', content: [
                        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Review previous action items' }] }] },
                        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Project updates' }] }] },
                    ]
                },
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Action Items' }] },
                {
                    type: 'taskList', content: [
                        { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '[Owner] Complete initial draft' }] }] },
                        { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '[Owner] Schedule follow-up' }] }] },
                    ]
                },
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

export const PROMPT_SUGGESTIONS = [
    'Write a professional email declining a meeting',
    'Create a product launch announcement',
    'Draft a performance review for a software engineer',
    'Write a technical blog post about microservices',
    'Create a project status report template',
    'Write a job description for a senior designer',
] as const;

// Derive a simple text preview from template content nodes
export function getTemplatePreview(template: DocumentTemplate): string {
    if (!template.content) return 'Blank document — start fresh';
    const nodes = (template.content as { content: Array<{ content?: Array<{ text?: string }> }> }).content;
    const lines: string[] = [];
    for (const node of nodes) {
        const text = node.content?.map((c) => c.text ?? '').join('') ?? '';
        if (text) lines.push(text);
        if (lines.length >= 3) break;
    }
    return lines.join(' · ');
}
