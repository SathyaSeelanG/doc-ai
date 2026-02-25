
import React, { useState } from 'react';
import { usePlannerStore } from '../../stores/plannerStore';
import { cn } from '@/lib/utils';
import { Loader2, CheckCircle2, Circle, PlayCircle, Sparkles, PauseCircle, RotateCw, XCircle, Workflow } from 'lucide-react';
import { toast } from 'sonner';

export const PlannerSidebar = () => {
    const {
        goal, steps, isPlanning, isExecuting, isPaused,
        updateStepStatus, startExecution, stopExecution, pauseExecution, resumeExecution, retryStep, setPendingInstruction
    } = usePlannerStore();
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
            // Tactical Pause Loop
            while (usePlannerStore.getState().isPaused && usePlannerStore.getState().isExecuting) {
                await new Promise(r => setTimeout(r, 500));
            }

            if (!usePlannerStore.getState().isExecuting) break;

            updateStepStatus(step.id, 'active');
            try {
                // Signal AISidebar to execute this instruction via store
                setPendingInstruction(step.description);
                await waitForStepCompletion();

                // Final check if paused right after completion to avoid jumping to next step instantly
                while (usePlannerStore.getState().isPaused && usePlannerStore.getState().isExecuting) {
                    await new Promise(r => setTimeout(r, 500));
                }

                updateStepStatus(step.id, 'completed');
            } catch {
                updateStepStatus(step.id, 'failed');
                toast.error(`Step "${step.action}" failed. Tactical pause suggested.`);
                pauseExecution(); // Auto-pause on failure
                break;
            }
        }

        stopExecution();
        setIsRunning(false);
        toast.success('Plan execution complete');
    };

    const completedSteps = steps.filter(s => s.status === 'completed').length;
    const progress = steps.length > 0 ? (completedSteps / steps.length) * 100 : 0;

    const currentStage = isPlanning ? 'STRATEGY' : isExecuting ? 'ENGAGEMENT' : completedSteps === steps.length && steps.length > 0 ? 'SUCCESS' : 'IDLE';

    return (
        <div className="w-80 border-r border-slate-200 bg-white/40 backdrop-blur-2xl p-5 h-full overflow-y-auto sidebar-glass flex flex-col transition-all duration-500">
            <div className="flex items-center justify-between mb-8 shrink-0">
                <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            "h-2 w-2 rounded-full animate-pulse shadow-[0_0_8px]",
                            currentStage === 'STRATEGY' ? "bg-amber-400 shadow-amber-400" :
                                currentStage === 'ENGAGEMENT' ? "bg-indigo-500 shadow-indigo-500" :
                                    currentStage === 'SUCCESS' ? "bg-emerald-500 shadow-emerald-500" : "bg-slate-300 shadow-slate-300"
                        )} />
                        <h2 className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-800">
                            Mission Control
                        </h2>
                    </div>
                    <div className="text-[9px] font-bold text-slate-400 tracking-widest pl-4">
                        PHASE: {currentStage}
                    </div>
                </div>
                {isRunning && (
                    <div className="px-2.5 py-1 rounded-md bg-slate-900 border border-indigo-500/30 text-indigo-400 text-[9px] font-black uppercase flex items-center gap-1.5 shadow-xl">
                        <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-ping" />
                        Live
                    </div>
                )}
            </div>

            {isPlanning && (
                <div className="flex flex-col items-center justify-center py-16 gap-4 animate-in fade-in zoom-in-95 duration-700">
                    <div className="relative h-16 w-16">
                        <div className="absolute inset-0 rounded-full border-2 border-indigo-500/20 border-t-indigo-500 animate-spin" />
                        <div className="absolute inset-2 rounded-full border-2 border-violet-500/20 border-b-violet-500 animate-spin [animation-duration:1.5s]" />
                        <Sparkles className="w-6 h-6 text-indigo-500 absolute inset-0 m-auto animate-pulse" />
                    </div>
                    <div className="text-center">
                        <span className="text-sm font-black text-slate-900 block tracking-tight">Intelligence Routing...</span>
                        <span className="text-[10px] text-slate-400 uppercase tracking-[0.15em] font-medium">Analyzing Documents</span>
                    </div>
                </div>
            )}

            {goal && !isPlanning && (
                <div className="mb-8 animate-in slide-in-from-top-4 duration-700">
                    <div className="p-5 rounded-2xl bg-slate-900 shadow-2xl shadow-indigo-500/20 border border-white/10 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                            <Sparkles size={40} className="text-white" />
                        </div>
                        <div className="text-[9px] font-black text-indigo-400 uppercase tracking-[0.2em] mb-2 opacity-90">Primary Objective</div>
                        <div className="text-xs font-medium text-indigo-50 leading-relaxed">
                            {goal}
                        </div>
                    </div>

                    {steps.length > 0 && (
                        <div className="mt-8 space-y-3">
                            <div className="flex items-center justify-between text-[10px] font-black text-slate-800 tracking-tighter">
                                <span className="flex items-center gap-2">
                                    <div className="h-1 w-3 bg-indigo-500 rounded-full" />
                                    EFFICIENCY DATA
                                </span>
                                <span>{Math.round(progress)}% COMPLETED</span>
                            </div>
                            <div className="h-2 w-full bg-slate-100 rounded-full p-0.5 border border-slate-200/50 shadow-inner">
                                <div
                                    className="h-full bg-gradient-to-r from-indigo-500 via-indigo-600 to-violet-600 rounded-full transition-all duration-1000 ease-out shadow-[0_0_15px_rgba(79,70,229,0.4)]"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                        </div>
                    )}
                </div>
            )}

            <div className="flex-1 space-y-4 pb-8">
                {steps.map((step, idx) => (
                    <div key={step.id} className={cn(
                        "group p-5 rounded-3xl border transition-all duration-500 relative overflow-hidden",
                        step.status === 'active'
                            ? "bg-white border-indigo-200 shadow-2xl shadow-indigo-500/10 ring-1 ring-indigo-500/10 translate-x-1"
                            : step.status === 'completed'
                                ? "bg-emerald-50/20 border-emerald-100/50 opacity-60 grayscale-[0.3]"
                                : "bg-white/40 border-slate-100 hover:border-slate-200 hover:bg-white"
                    )}>
                        <div className="flex items-start gap-4">
                            <div className="mt-0.5 shrink-0">
                                {step.status === 'active' ? (
                                    <div className="h-6 w-6 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
                                        <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
                                    </div>
                                ) : step.status === 'completed' ? (
                                    <div className="h-6 w-6 rounded-xl bg-emerald-500 flex items-center justify-center">
                                        <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                                    </div>
                                ) : (
                                    <div className="h-6 w-6 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] font-black text-slate-400">
                                        0{idx + 1}
                                    </div>
                                )}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className={cn(
                                    "text-xs font-black tracking-tight transition-colors",
                                    step.status === 'active' ? "text-indigo-600" :
                                        step.status === 'completed' ? "text-slate-500 line-through decoration-emerald-500/30" : "text-slate-900"
                                )}>
                                    {step.action}
                                </div>
                                <div className="text-[10px] text-slate-500 mt-1.5 leading-relaxed font-medium">
                                    {step.description}
                                </div>
                                {step.status === 'active' && (
                                    <div className="mt-3 flex items-center gap-1.5 animate-pulse">
                                        <div className="h-1.5 w-1.5 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(79,70,229,0.6)]" />
                                        <span className="text-[9px] font-black text-indigo-500 uppercase tracking-widest">Executing Tactical Logic</span>
                                    </div>
                                )}
                                {step.status === 'failed' && (
                                    <div className="mt-3 flex items-center gap-2">
                                        <button
                                            onClick={() => retryStep(step.id)}
                                            className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
                                        >
                                            <RotateCw size={10} />
                                            Retry Operative
                                        </button>
                                        <span className="text-[9px] font-bold text-rose-500 uppercase">Step Failed</span>
                                    </div>
                                )}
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
                        <span className="text-xs font-black uppercase tracking-widest">Initiate Mission</span>
                    </button>
                )}

                {isRunning && (
                    <div className="space-y-2">
                        <div className={cn(
                            "w-full flex items-center justify-between px-4 py-3 rounded-2xl shadow-xl transition-all duration-500",
                            isPaused ? "bg-amber-500 text-white shadow-amber-500/30" : "bg-indigo-600 text-white shadow-indigo-500/30"
                        )}>
                            <div className="flex items-center gap-3">
                                {isPaused ? (
                                    <PauseCircle className="w-4 h-4 animate-pulse" />
                                ) : (
                                    <Loader2 className="w-4 h-4 animate-spin text-indigo-200" />
                                )}
                                <span className="text-xs font-black uppercase tracking-widest">
                                    {isPaused ? 'Mission Paused' : `Executing: Step ${completedSteps + 1}`}
                                </span>
                            </div>
                            <div className="flex gap-1.5">
                                {isPaused ? (
                                    <button
                                        onClick={resumeExecution}
                                        className="h-7 px-3 rounded-xl bg-white/20 hover:bg-white text-white hover:text-amber-600 transition-all text-[10px] font-black uppercase tracking-widest border border-white/30"
                                    >
                                        Resume
                                    </button>
                                ) : (
                                    <button
                                        onClick={pauseExecution}
                                        className="h-7 px-3 rounded-xl bg-black/10 hover:bg-black/30 text-white transition-all text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5"
                                    >
                                        <PauseCircle size={12} />
                                        Pause
                                    </button>
                                )}
                                <button
                                    onClick={() => { stopExecution(); setIsRunning(false); }}
                                    className="h-7 w-7 rounded-xl bg-black/10 hover:bg-rose-500 hover:text-white transition-all flex items-center justify-center p-0"
                                >
                                    <XCircle size={14} />
                                </button>
                            </div>
                        </div>
                        {!isPaused && (
                            <div className="flex items-center justify-center gap-2 py-1">
                                <span className="h-1 w-1 rounded-full bg-indigo-500 animate-ping" />
                                <span className="text-[8px] font-black text-slate-400 uppercase tracking-[0.2em]">Signal High • Connection Stable</span>
                            </div>
                        )}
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
