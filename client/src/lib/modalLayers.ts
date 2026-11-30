/**
 * Bookkeeping shared by every open `Sheet`: body scroll lock while at least
 * one is open, and Escape routed to the topmost one only.
 */

export interface ModalLayerOptions {
  /** Called when Escape is pressed while this layer is the topmost one. */
  onEscape: () => void;
}

const openLayers: ModalLayerOptions[] = [];
let savedBodyOverflow: string | null = null;
let listening = false;

function handleKeyDown(event: KeyboardEvent): void {
  // A control inside the sheet (an open dropdown) may have used this Escape.
  if (event.key !== 'Escape' || event.defaultPrevented) {
    return;
  }
  if (escapeTopModalLayer()) {
    event.preventDefault();
  }
}

/** Number of open layers. */
export function getModalLayerCount(): number {
  return openLayers.length;
}

/** Sends Escape to the topmost layer. Returns false when no layer is open. */
export function escapeTopModalLayer(): boolean {
  const top = openLayers[openLayers.length - 1];
  if (!top) {
    return false;
  }
  top.onEscape();
  return true;
}

/**
 * Registers an open layer. The first one locks body scroll and starts
 * listening for Escape. Returns a release function; releasing the last layer
 * restores scroll and stops listening. Releasing twice is safe.
 */
export function acquireModalLayer(options: ModalLayerOptions): () => void {
  openLayers.push(options);

  if (openLayers.length === 1) {
    if (typeof document !== 'undefined' && document.body) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('keydown', handleKeyDown);
      listening = true;
    }
  }

  let released = false;
  return () => {
    if (released) {
      return;
    }
    released = true;
    const index = openLayers.indexOf(options);
    if (index !== -1) {
      openLayers.splice(index, 1);
    }
    if (openLayers.length > 0) {
      return;
    }
    if (listening && typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleKeyDown);
      listening = false;
    }
    if (savedBodyOverflow !== null && typeof document !== 'undefined' && document.body) {
      document.body.style.overflow = savedBodyOverflow;
    }
    savedBodyOverflow = null;
  };
}
