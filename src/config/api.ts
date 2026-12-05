export function resolveApiBaseUrl(value: string | undefined, development: boolean): string | null {
  try {
    const url = new URL(value?.trim() ?? '');
    if (url.protocol !== 'https:' && !(development && url.protocol === 'http:')) return null;
    if (!url.hostname || url.username || url.password || url.search || url.hash) return null;
    return url.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}