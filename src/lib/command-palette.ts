/** CommandPalette-i istənilən komponentdən açmaq üçün helper. */
export function openCommandPalette() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event("yaylaq:open-cmdk"));
}
