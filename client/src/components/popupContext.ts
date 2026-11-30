import { createContext } from 'react';

/**
 * Where dropdowns render. A `Sheet` provides an element inside its dialog so
 * dropdowns are not clipped by the sheet's scroll area and stay inside the
 * modal for screen readers. Outside a sheet the value is null and dropdowns
 * render in `document.body`.
 */
export const PopupContainerContext = createContext<HTMLElement | null>(null);
