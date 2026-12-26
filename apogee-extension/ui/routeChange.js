// Plain anchors stay on the same page; "#/..." and "#!..." are hash routes.
export function pageKey(url) {
  if (!url) return "";
  const parsed = new URL(url);
  if (!/^#[!/]/.test(parsed.hash)) parsed.hash = "";
  return parsed.href;
}

export function isRouteChange(activeUrl, nextUrl) {
  return Boolean(nextUrl) && pageKey(activeUrl) !== pageKey(nextUrl);
}
