export function usesMobilePlayer() {
  return window.matchMedia("(max-width: 670px), (pointer: coarse)").matches;
}
