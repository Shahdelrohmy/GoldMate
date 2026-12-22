/** Go back when there is a screen to go back to; otherwise open the start screen (no "GO_BACK was not handled" warning). */
export function goBack(router: { canGoBack: () => boolean; back: () => void; replace: (href: '/') => void }): void {
  if (router.canGoBack()) router.back()
  else router.replace('/')
}
