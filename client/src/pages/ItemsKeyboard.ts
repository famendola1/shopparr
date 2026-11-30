/**
 * On touch screens, puts the on-screen keyboard away. Call it after Enter
 * (the keyboard's Done key) saved a field. With a mouse or a hardware
 * keyboard the focus stays where it is.
 */
export function itemsDismissKeyboard(): void {
  if (
    window.matchMedia('(pointer: coarse)').matches &&
    document.activeElement instanceof HTMLElement
  ) {
    document.activeElement.blur();
  }
}
