export function publicLink(verifyUrl: string | undefined, slug: string) {
  return verifyUrl ? verifyUrl.replace(/\/verify\/[^/]+$/, `/p/${slug}`) : `/p/${slug}`;
}

export function publicQrSrc(slug: string) {
  return `/api/v1/public/portfolios/${slug}/qr.svg`;
}
