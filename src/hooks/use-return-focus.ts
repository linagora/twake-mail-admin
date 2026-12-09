import { useCallback, useEffect, useRef } from "react";

const TABBABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type=\"hidden\"])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex=\"-1\"])",
].join(", ");

/** How long after the dialog closed the removal of the opener, e.g. by the list refetch, still moves the focus. */
export const FALLBACK_WATCH_MS = 5000;

interface ReturnTarget {
  opener: HTMLElement;
  /** The controls of the page following the opener, then those preceding it, closest first. */
  neighbours: HTMLElement[];
  /** The containers of the opener, innermost first: its row, its list, its section... */
  scopes: HTMLElement[];
}

function focusedElement(): HTMLElement | null {
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

const isFocusLost = (): boolean => focusedElement() === null;

const canTakeFocus = (element: HTMLElement): boolean =>
  element.isConnected && !element.matches(":disabled") && !element.closest("[inert], [hidden], [aria-hidden=\"true\"]");

const tabbableIn = (scope: ParentNode): HTMLElement[] => Array.from(scope.querySelectorAll<HTMLElement>(TABBABLE));

const isAfter = (opener: HTMLElement, element: HTMLElement): boolean =>
  (opener.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

function neighboursOf(opener: HTMLElement): HTMLElement[] {
  const others = tabbableIn(document).filter((element) => element !== opener && !opener.contains(element));
  return [...others.filter((element) => isAfter(opener, element)), ...others.filter((element) => !isAfter(opener, element)).reverse()];
}

function scopesOf(opener: HTMLElement): HTMLElement[] {
  const scopes: HTMLElement[] = [];
  for (let parent = opener.parentElement; parent; parent = parent.parentElement) scopes.push(parent);
  return scopes;
}

function rememberTarget(): ReturnTarget | null {
  const opener = focusedElement();
  return opener && { opener, neighbours: neighboursOf(opener), scopes: scopesOf(opener) };
}

/**
 * The control replacing an opener removed from the page, e.g. the delete button of a deleted row:
 * within its closest container still shown, the next control (or the previous one), else its first one.
 */
function fallbackOf({ neighbours, scopes }: ReturnTarget): HTMLElement | null {
  const available = neighbours.filter(canTakeFocus);
  return scopes
    .filter((scope) => scope.isConnected)
    .map((scope) => available.find((element) => scope.contains(element)) ?? tabbableIn(scope).find(canTakeFocus))
    .find((element) => element !== undefined) ?? null;
}

function focusFallback(target: ReturnTarget): boolean {
  const fallback = fallbackOf(target);
  fallback?.focus();
  return fallback !== null;
}

/**
 * Gives the focus to a neighbour of the opener when the confirmed action removes it after the dialog
 * closed, e.g. once the list is reloaded without the deleted row. Returns the function stopping the watch.
 */
function watchRemoval(target: ReturnTarget): () => void {
  const observer = new MutationObserver(() => {
    if (target.opener.isConnected) return;
    if (!isFocusLost() || focusFallback(target)) stop();
  });
  const timeout = window.setTimeout(() => stop(), FALLBACK_WATCH_MS);
  function stop() {
    observer.disconnect();
    window.clearTimeout(timeout);
  }
  observer.observe(document.body, { childList: true, subtree: true });
  return stop;
}

/**
 * Returns the focus to the control that opened a controlled dialog (one without DialogTrigger).
 * Radix restores the focus to the dialog trigger only: without one, closing drops it to the body.
 * When the dialog's action removes that control (a deleted row), the focus goes to its neighbour instead.
 * Call rememberFocus when opening the dialog and pass restoreFocus to DialogContent's onCloseAutoFocus.
 */
export function useReturnFocus() {
  const returnTargetRef = useRef<ReturnTarget | null>(null);
  const stopWatchRef = useRef<(() => void) | null>(null);

  const stopWatch = useCallback(() => {
    stopWatchRef.current?.();
    stopWatchRef.current = null;
  }, []);

  useEffect(() => stopWatch, [stopWatch]);

  const rememberFocus = useCallback(() => {
    stopWatch();
    returnTargetRef.current = rememberTarget();
  }, [stopWatch]);

  const restoreFocus = useCallback((event: Event) => {
    const target = returnTargetRef.current;
    returnTargetRef.current = null;
    if (!target) return;
    if (target.opener.isConnected) {
      event.preventDefault();
      target.opener.focus();
      stopWatchRef.current = watchRemoval(target);
    } else if (focusFallback(target)) {
      event.preventDefault();
    }
  }, []);

  return { rememberFocus, restoreFocus };
}
