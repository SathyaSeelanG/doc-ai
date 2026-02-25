
import { create } from 'zustand';

export interface PlanStep {
    id: number;
    action: string;
    description: string;
    status: 'pending' | 'active' | 'completed' | 'failed';
    params?: any;
}

interface PlannerState {
    goal: string | null;
    steps: PlanStep[];
    isPlanning: boolean;
    isExecuting: boolean;
    isPaused: boolean;
    showPlanner: boolean;
    togglePlanner: () => void;

    // ── Planner ↔ AISidebar coordination (replaces window event bus) ──────────
    // Set by PlannerSidebar to trigger an AI step; cleared by AISidebar after reading.
    pendingInstruction: string | null;
    setPendingInstruction: (inst: string | null) => void;
    // Monotonic counter incremented by AISidebar after each step completes.
    lastStepCompletedAt: number;
    incrementLastStepCompleted: () => void;

    setPlan: (goal: string, steps: PlanStep[]) => void;
    updateStepStatus: (id: number, status: PlanStep['status']) => void;
    startPlanning: () => void;
    stopPlanning: () => void;
    startExecution: () => void;
    stopExecution: () => void;
    pauseExecution: () => void;
    resumeExecution: () => void;
    retryStep: (id: number) => void;
    reset: () => void;
}

export const usePlannerStore = create<PlannerState>((set) => ({
    goal: null,
    steps: [],
    isPlanning: false,
    isExecuting: false,
    isPaused: false,
    showPlanner: false,
    togglePlanner: () => set((state) => ({ showPlanner: !state.showPlanner })),

    pendingInstruction: null,
    setPendingInstruction: (pendingInstruction) => set({ pendingInstruction }),
    lastStepCompletedAt: 0,
    incrementLastStepCompleted: () => set((state) => ({ lastStepCompletedAt: state.lastStepCompletedAt + 1 })),

    setPlan: (goal, steps) => set({ goal, steps }),

    updateStepStatus: (id, status) => set((state) => ({
        steps: state.steps.map((s) => s.id === id ? { ...s, status } : s)
    })),

    startPlanning: () => set({ isPlanning: true }),
    stopPlanning: () => set({ isPlanning: false }),

    startExecution: () => set({ isExecuting: true, isPaused: false }),
    stopExecution: () => set({ isExecuting: false, isPaused: false }),
    pauseExecution: () => set({ isPaused: true }),
    resumeExecution: () => set({ isPaused: false }),

    retryStep: (id) => set((state) => ({
        steps: state.steps.map((s) => s.id === id ? { ...s, status: 'pending' as const } : s)
    })),

    reset: () => set({ goal: null, steps: [], isPlanning: false, isExecuting: false, isPaused: false, showPlanner: false })
}));
