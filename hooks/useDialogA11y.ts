import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isElementVisible(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (el.offsetParent !== null || style.position === 'fixed') return true;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(el =>
    isElementVisible(el)
  );
}

function getVisibleAccessibilityTrigger(container: HTMLElement): HTMLElement | null {
  // Exclude the trigger from the Tab cycle when the Accessibility Menu dialog itself is topmost
  if (container.hasAttribute('data-a11y-dialog') || container.closest('.a11y-menu-anchor')) {
    return null;
  }
  const trigger = document.querySelector<HTMLElement>('button[data-a11y-trigger="true"]');
  if (!trigger || container.contains(trigger) || !isElementVisible(trigger)) {
    return null;
  }
  return trigger;
}

// Reference-counted stack of open dialogs for scroll locking, overlay suppression,
// and strict LIFO keyboard handling regardless of DOM mounting order.
let nextDialogId = 1;
const openDialogStack: number[] = [];
let openDialogCount = 0;
let previousBodyOverflow: string | null = null;

function registerOpenDialog(dialogId: number) {
  openDialogStack.push(dialogId);
  openDialogCount = openDialogStack.length;

  if (openDialogCount === 1) {
    previousBodyOverflow = document.body.style.overflow;
    document.documentElement.dataset.dialogOpen = 'true';
    document.body.style.overflow = 'hidden';
  }
}

function unregisterOpenDialog(dialogId: number) {
  const index = openDialogStack.indexOf(dialogId);
  if (index !== -1) {
    openDialogStack.splice(index, 1);
  }
  openDialogCount = openDialogStack.length;

  if (openDialogCount === 0) {
    delete document.documentElement.dataset.dialogOpen;
    document.body.style.overflow = previousBodyOverflow ?? '';
    previousBodyOverflow = null;
  }
}

export interface UseDialogA11yOptions {
  isOpen: boolean;
  onClose: () => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
  restoreFocus?: boolean;
  closeOnEscape?: boolean;
}

export function useDialogA11y({
  isOpen,
  onClose,
  initialFocusRef,
  restoreFocus = true,
  closeOnEscape = true,
}: UseDialogA11yOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    const dialogId = nextDialogId++;
    registerOpenDialog(dialogId);

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusTimer = window.setTimeout(() => {
      const container = containerRef.current;
      if (!container) return;
      const target =
        initialFocusRef?.current ||
        getFocusableElements(container)[0] ||
        container;
      if (target === container && !container.hasAttribute('tabindex')) {
        container.setAttribute('tabindex', '-1');
      }
      if (target && typeof target.focus === 'function') {
        target.focus({ preventScroll: true });
      }
    }, 10);

    const handleKeyDown = (event: KeyboardEvent) => {
      const container = containerRef.current;
      if (!container) return;

      // Only let the topmost opened dialog handle Escape and Tab trapping
      if (openDialogStack[openDialogStack.length - 1] !== dialogId) {
        return;
      }

      if (event.key === 'Escape' && closeOnEscape) {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const containerFocusables = getFocusableElements(container);
        const a11yTrigger = getVisibleAccessibilityTrigger(container);
        const focusables = a11yTrigger
          ? [...containerFocusables, a11yTrigger]
          : containerFocusables;

        if (focusables.length === 0) {
          event.preventDefault();
          container.focus({ preventScroll: true });
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const lastInContainer = containerFocusables[containerFocusables.length - 1] ?? null;
        const active = document.activeElement as HTMLElement | null;
        const isInsideCycle = Boolean(active && (container.contains(active) || active === a11yTrigger));

        if (event.shiftKey) {
          if (!active || active === first || !isInsideCycle) {
            event.preventDefault();
            last.focus();
          } else if (a11yTrigger && active === a11yTrigger && lastInContainer) {
            event.preventDefault();
            lastInContainer.focus();
          }
        } else {
          if (!active || active === last || !isInsideCycle) {
            event.preventDefault();
            first.focus();
          } else if (a11yTrigger && lastInContainer && active === lastInContainer) {
            event.preventDefault();
            a11yTrigger.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
      unregisterOpenDialog(dialogId);

      if (restoreFocus && previousFocusRef.current && previousFocusRef.current.isConnected) {
        const toRestore = previousFocusRef.current;
        window.setTimeout(() => {
          if (toRestore.isConnected) {
            toRestore.focus({ preventScroll: true });
          }
        }, 0);
      }
    };
  }, [isOpen, restoreFocus, closeOnEscape, initialFocusRef]);

  return containerRef;
}
