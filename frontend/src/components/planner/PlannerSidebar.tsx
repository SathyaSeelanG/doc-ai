
import React, { useState } from 'react';
import { usePlannerStore } from '../../stores/plannerStore';
import { cn } from '@/lib/utils';
import { Loader2, CheckCircle2, Circle, PlayCircle, Sparkles } from 'lucide-react';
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

    const completedSteps = steps.filter(s => s.status === 'completed').length;
    const progress = steps.length > 0 ? (completedSteps / steps.length) * 100 : 0;

    return (
        <div className="w-80 border-r border-slate-200 bg-white/50 backdrop-blur-xl p-5 h-full overflow-y-auto sidebar-glass flex flex-col">
            <div className="flex items-center justify-between mb-6 shrink-0">
                <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-indigo-500 animate-pulse" />
                    <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                        Mission Control
                    </h2>
                </div>
                {isRunning && (
                    <div className="px-2 py-0.5 rounded-full bg-indigo-500 text-white text-[9px] font-black uppercase animate-pulse shadow-lg shadow-indigo-500/20">
                        Live
                    </div>
                )}
            </div>

            {isPlanning && (
                <div className="flex flex-col items-center justify-center py-12 gap-3 animate-in fade-in zoom-in-95 duration-500">
                    <div className="relative">
                        <Loader2 className="w-10 h-10 text-indigo-500 animate-spin" />
                        <Sparkles className="w-4 h-4 text-indigo-400 absolute inset-0 m-auto animate-pulse" />
                    </div>
                    <div className="text-center">
                        <span className="text-xs font-bold text-slate-800 block">Decomposing Task</span>
                        <span className="text-[10px] text-slate-400 uppercase tracking-widest font-medium">Building Strategy...</span>
                    </div>
                </div>
            )}

            {goal && !isPlanning && (
                <div className="mb-6 animate-in slide-in-from-top-2 duration-500">
                    <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-xl shadow-indigo-500/20">
                        <div className="text-[9px] font-black text-indigo-100 uppercase tracking-widest mb-1.5 opacity-80">Primary Objective</div>
                        <div className="text-xs font-bold text-white leading-relaxed line-clamp-3">
                            {goal}
                        </div>
                    </div>

                    {steps.length > 0 && (
                        <div className="mt-6 space-y-2">
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                                <span>PROGRESS</span>
                                <span>{Math.round(progress)}%</span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200/50">
                                <div
                                    className="h-full bg-gradient-to-r from-indigo-500 via-indigo-600 to-violet-600 transition-all duration-1000 ease-out shadow-[0_0_10px_rgba(79,70,229,0.5)]"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                        </div>
                    )}
                </div>
            )}

            <div className="flex-1 space-y-3 pb-6">
                {steps.map((step, idx) => (
                    <div key={step.id} className={cn(
                        "group p-4 rounded-2xl border transition-all duration-300 relative overflow-hidden",
                        step.status === 'active'
                            ? "bg-white border-indigo-200 shadow-xl shadow-indigo-500/5 ring-1 ring-indigo-500/20 translate-x-1"
                            : step.status === 'completed'
                                ? "bg-emerald-50/30 border-emerald-100/50 opacity-80"
                                : "bg-white/50 border-slate-100 text-slate-400 grayscale-[0.5]"
                    )}>
                        {step.status === 'active' && (
                            <div className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-500" />
                        )}

                        <div className="flex items-start gap-3">
                            <div className="mt-0.5 shrink-0">
                                {step.status === 'active' ? (
                                    <div className="h-5 w-5 rounded-full bg-indigo-500 flex items-center justify-center">
                                        <Loader2 className="w-3 h-3 text-white animate-spin" />
                                    </div>
                                ) : step.status === 'completed' ? (
                                    <div className="h-5 w-5 rounded-full bg-emerald-500 flex items-center justify-center">
                                        <CheckCircle2 className="w-3 h-3 text-white" />
                                    </div>
                                ) : (
                                    <div className="h-5 w-5 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-bold">
                                        {idx + 1}
                                    </div>
                                )}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className={cn(
                                    "text-xs font-bold transition-colors",
                                    step.status === 'active' ? "text-indigo-600" :
                                        step.status === 'completed' ? "text-slate-500 line-through decoration-emerald-500/30" : "text-slate-800"
                                )}>
                                    {step.action}
                                </div>
                                <div className="text-[10px] text-slate-400 mt-1 leading-relaxed line-clamp-2 italic">
                                    {step.description}
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            <div className="pt-4 mt-auto shrink-0 space-y-3">
                {steps.length > 0 && !isRunning && steps.some(s => s.status === 'pending') && (
                    <button
                        onClick={handleExecutePlan}
                        className="group w-full flex items-center justify-center gap-2 bg-slate-900 text-white py-3 rounded-2xl hover:bg-black transition-all shadow-2xl shadow-indigo-500/10 active:scale-95 hover:shadow-indigo-500/20"
                    >
                        <PlayCircle className="w-4 h-4 text-indigo-400 group-hover:scale-110 transition-transform" />
                        <span className="text-xs font-black uppercase tracking-widest">Execute Strategy</span>
                    </button>
                )}

                {isRunning && (
                    <div className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-500 to-indigo-600 text-white py-3 rounded-2xl shadow-xl shadow-indigo-500/30 animate-pulse">
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-200" />
                        <span className="text-xs font-black uppercase tracking-widest">Executing Pass {completedSteps + 1}</span>
                    </div>
                )}

                {!isRunning && steps.length > 0 && steps.every(s => s.status === 'completed') && (
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100 flex flex-col items-center text-center animate-in zoom-in-95">
                        <CheckCircle2 className="h-6 w-6 text-emerald-500 mb-2" />
                        <div className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">Mission Completed</div>
                        <div className="text-[9px] text-emerald-600 mt-1">Goal achieved successfully.</div>
                    </div>
                )}
            </div>
        </div>
    );
};
