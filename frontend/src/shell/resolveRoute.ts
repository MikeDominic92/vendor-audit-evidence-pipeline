export function resolveRoute(
  pathname: string,
  search: string,
): { view: 'landing' | 'console'; normalizedUrl: string | null } {
  if (pathname === '/console' || pathname.startsWith('/console/')) {
    return { view: 'console', normalizedUrl: null };
  }

  if (pathname === '/' || pathname === '' || pathname === '/index.html') {
    const params = new URLSearchParams(search);
    if (params.has('profile') || params.has('tab') || params.has('mode')) {
      const query = search.startsWith('?') ? search : '?' + search;
      return { view: 'console', normalizedUrl: '/console' + query };
    }
  }

  return { view: 'landing', normalizedUrl: null };
}
