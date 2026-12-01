/**
 * Two kinds of banners can announce the same thing while the app is open: the one for my partner's
 * new items (InAppBanner) and server notices (InAppNotice). This lets the second stay quiet.
 */
let last = 0
export function markBanner() {
  last = Date.now()
}
export function bannerRecently(ms: number): boolean {
  return Date.now() - last < ms
}
