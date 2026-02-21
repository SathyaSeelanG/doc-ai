
import React, { useState } from 'react';
import { usePlannerStore } from '../../stores/plannerStore';
import { cn } from '@/lib/utils';
import { Loader2, CheckCircle2, Circle, PlayCircle } from 'lucide-react';
import { toast } from 'sonner';

export const PlannerSidebar = () => {
    const { goal, steps, isPlanning, isExecuting, updateStepStatus, startExecution, stopExecution, setPendingInstruction } =
        usePlannerStore();
    const [isRunning, setIsRunning] = useState(false);

    if (!goal && !isPlanning) return null;

    /** Wait for AISidebar to complete one step via the Zustand store counter. */
    const waitForStepCompletion = () =>
        new Promise<void>((resolve) => {
            const initial = usePlannerStore.getState().lastStepCompletedAt;
            const unsubscribe = usePlannerStore.subscribe((state) => {
                if (state.lastStepCompletedAt !== initial) {
                    unsubscribe();
                    resolve();
                }
            });
            // Resolve after 30 s if AISidebar never signals completion
            setTimeout(() => {
                unsubscribe();
                resolve();
            }, 30_000);
        });

    /** Execute all pending steps sequentially via the AI sidebar. */
    const handleExecutePlan = async () => {
        const pendingSteps = steps.filter(s => s.status === 'pending');
        if (pendingSteps.length === 0) return;

        setIsRunning(true);
        startExecution();

        for (const step of pendingSteps) {
            updateStepStatus(step.id, 'active');
            try {
                // Signal AISidebar to execute this instruction via store (no window events)
                setPendingInstruction(step.description);
                await waitForStepCompletion();
                updateStepStatus(step.id, 'completed');
            } catch {
                updateStepStatus(step.id, 'failed');
                toast.error(`Step "${step.action}" failed`);
                break;
            }
        }

        stopExecution();
        setIsRunning(false);
        toast.success('Plan execution complete');
    };

    return (
        <div className="w-80 border-r border-slate-200 bg-slate-50 p-4 h-full overflow-y-auto">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-4">
                Planner Agent
            </h2>

            {isPlanning && (
                <div className="flex items-center gap-2 text-blue-600 mb-4 animate-pulse">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="text-sm font-medium">Decomposing task...</span>
                </div>
            )}

            {goal && (
                <div className="mb-6">
                    <div className="text-xs font-semibold text-slate-400 mb-1">GOAL</div>
                    <div className="text-sm font-medium text-slate-800">{goal}</div>
                </div>
            )}

            <div className="space-y-4">
                {steps.map((step) => (
                    <div key={step.id} className={cn(
                        "p-3 rounded-lg border text-sm transition-all",
                        step.status === 'active' ? "bg-white border-blue-200 shadow-sm" :
                            step.status === 'completed' ? "bg-green-50/50 border-green-100" :
                                "bg-slate-100 border-transparent text-slate-500"
                    )}>
                        <div className="flex items-start gap-3">
                            <div className="mt-0.5 shrink-0">
                                {step.status === 'active' ? (
                                    <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
                                ) : step.status === 'completed' ? (
                                    <CheckCircle2 className="w-4 h-4 text-green-600" />
                                ) : (
                                    <Circle className="w-4 h-4 text-slate-300" />
                                )}
                            </div>
                            <div>
                                <div className="font-medium text-slate-900">{step.action}</div>
                                <div className="text-xs text-slate-500 mt-1 leading-relaxed">
                                    {step.description}
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {steps.length > 0 && !isRunning && steps.some(s => s.status === 'pending') && (
                <button
                    onClick={handleExecutePlan}
                    className="mt-6 w-full flex items-center justify-center gap-2 bg-slate-900 text-white py-2 rounded-md hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                    <PlayCircle className="w-4 h-4" />
                    <span className="text-sm font-medium">Execute Plan</span>
                </button>
            )}

            {isRunning && (
                <div className="mt-6 w-full flex items-center justify-center gap-2 bg-blue-600 text-white py-2 rounded-md">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="text-sm font-medium">Executing…</span>
                </div>
            )}
        </div>
    );
};
