/** Address of the Socket.IO server: the configured one, or this website. A secure page cannot use an http:// address. */
export function socketUrl(configured: string, page: Pick<Location, 'origin' | 'protocol'>): string {
  const blocked = page.protocol === 'https:' && configured.startsWith('http:');
  return configured && !blocked ? configured : page.origin;
}
