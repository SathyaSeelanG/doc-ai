import { useEffect } from 'react';

interface ShortcutCallbacks {
    onCommandPalette: () => void;
    onFindReplace: () => void;
    onAIToggle?: () => void;
    onOutlineToggle?: () => void;
    onPlannerToggle?: () => void;
    onMemoryClear?: () => void;
    onShortcutsHelp?: () => void;
}

/**
 * Registers document-level keyboard shortcuts for the editor.
 * All shortcuts are cleaned up on unmount.
 *
 * Registered shortcuts:
 *  Ctrl/Cmd + K         → Command Palette
 *  Ctrl/Cmd + F         → Find & Replace
 *  Ctrl/Cmd + Shift + A → Toggle AI Sidebar
 *  Ctrl/Cmd + Shift + O → Toggle Outline Panel
 *  Ctrl/Cmd + /         → Keyboard Shortcuts Help
 */
export function useKeyboardShortcuts({
    onCommandPalette,
    onFindReplace,
    onAIToggle,
    onOutlineToggle,
    onPlannerToggle,
    onMemoryClear,
    onShortcutsHelp,
}: ShortcutCallbacks) {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const mod = e.ctrlKey || e.metaKey;
            if (!mod) return;

            // Ctrl/Cmd + K — command palette (intercept before browser bookmark shortcut)
            if (e.key === 'k' && !e.shiftKey) {
                e.preventDefault();
                onCommandPalette();
                return;
            }

            if (e.key === 'f' && !e.shiftKey) {
                e.preventDefault();
                onFindReplace();
                return;
            }

            if (e.shiftKey) {
                switch (e.key.toLowerCase()) {
                    case 'a':
                        e.preventDefault();
                        onAIToggle?.();
                        break;
                    case 'o':
                        e.preventDefault();
                        onOutlineToggle?.();
                        break;
                    case 'p':
                        e.preventDefault();
                        onPlannerToggle?.();
                        break;
                    case 'l':
                        e.preventDefault();
                        onMemoryClear?.();
                        break;
                }
                return;
            }

            if (e.key === '/') {
                e.preventDefault();
                onShortcutsHelp?.();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [onCommandPalette, onFindReplace, onAIToggle, onOutlineToggle, onShortcutsHelp]);
}
