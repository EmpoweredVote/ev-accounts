/**
 * Navigate the whole page to another site (a feature app after sign-in).
 * A module of its own so tests can record where the page went: jsdom does
 * not implement cross-origin navigation.
 */
export function leavePage(url: string): void {
  window.location.href = url;
}
