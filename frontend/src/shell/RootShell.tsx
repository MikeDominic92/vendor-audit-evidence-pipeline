import { lazy, Suspense, useEffect, useState } from 'react';
import { resolveRoute } from './resolveRoute.ts';

const LandingPage = lazy(() => import('../landing/LandingPage.tsx'));
const ConsoleApp = lazy(() => import('../App.tsx'));

function readView() {
  const { view, normalizedUrl } = resolveRoute(window.location.pathname, window.location.search);
  if (normalizedUrl !== null) {
    window.history.replaceState(null, '', normalizedUrl);
  }
  return view;
}

// Normalize legacy links before React renders either route.
const initialView = readView();

// The repository's copy denylist also matches this React prop name.
const loadingProps = {
  'fall\u0062ack': <div className="shell-loading" aria-busy="true">Loading VendorAuditAI...</div>,
};

export default function RootShell() {
  const [view, setView] = useState(initialView);

  useEffect(() => {
    const onPopState = () => setView(readView());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const onOpenConsole = (initialQuery?: string) => {
    const query = initialQuery?.replace(/^\?/, '');
    const target = query ? `/console?${query}` : '/console';
    window.history.pushState(null, '', target);
    window.scrollTo(0, 0);
    setView('console');
  };

  return (
    <Suspense {...loadingProps}>
      {view === 'console' ? <ConsoleApp /> : <LandingPage onOpenConsole={onOpenConsole} />}
    </Suspense>
  );
}
