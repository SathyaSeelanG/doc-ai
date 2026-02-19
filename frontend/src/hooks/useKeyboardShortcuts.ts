import { useEffect } from 'react';

interface ShortcutCallbacks {
    onFindReplace: () => void;
    onAIToggle?: () => void;
    onFocusMode?: () => void;
    onOutlineToggle?: () => void;
    onShortcutsHelp?: () => void;
}

/**
 * Registers document-level keyboard shortcuts for the editor.
 * All shortcuts are cleaned up on unmount.
 *
 * Registered shortcuts:
 *  Ctrl/Cmd + F         → Find & Replace
 *  Ctrl/Cmd + Shift + A → Toggle AI Sidebar
 *  Ctrl/Cmd + Shift + F → Toggle Focus Mode
 *  Ctrl/Cmd + Shift + O → Toggle Outline Panel
 *  Ctrl/Cmd + /         → Keyboard Shortcuts Help
 */
export function useKeyboardShortcuts({
    onFindReplace,
    onAIToggle,
    onFocusMode,
    onOutlineToggle,
    onShortcutsHelp,
}: ShortcutCallbacks) {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const mod = e.ctrlKey || e.metaKey;
            if (!mod) return;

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
                    case 'f':
                        e.preventDefault();
                        onFocusMode?.();
                        break;
                    case 'o':
                        e.preventDefault();
                        onOutlineToggle?.();
                        break;
                }
                return;
            }

            if (e.key === '/') {
                e.preventDefault();
                onShortcutsHelp?.();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onFindReplace, onAIToggle, onFocusMode, onOutlineToggle, onShortcutsHelp]);
}
