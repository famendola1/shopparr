import { useEffect } from 'react';
import { AppShell } from './components/AppShell';
import { Button } from './components/Button';
import { EmptyState } from './components/EmptyState';
import { ListSkeleton } from './components/Spinner';
import { Toaster } from './components/Toaster';
import { navItemFor, useAppRouter } from './hooks/useAppRouter';
import { ItemsPage } from './pages/ItemsPage';
import { ListPage } from './pages/ListPage';
import { StoresPage } from './pages/StoresPage';
import { AppProvider, useApp } from './state';

function Routes() {
  const { route } = useAppRouter();
  const { loading, loadError, reload } = useApp();
  const nav = navItemFor(route);

  useEffect(() => {
    document.title = nav.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', nav.description);
    // Unknown paths render the list, so make the address bar say so too.
    if (window.location.pathname !== nav.route) {
      window.history.replaceState(null, '', nav.route);
    }
  }, [nav]);

  if (loading) {
    return (
      <AppShell title={nav.label}>
        <ListSkeleton id="app-loading" rows={6} />
      </AppShell>
    );
  }

  if (loadError) {
    return (
      <AppShell title={nav.label}>
        <EmptyState
          id="app-load-error"
          icon="alert"
          tone="danger"
          title="Could not load your list"
          message={loadError}
          action={
            <Button id="app-load-retry" variant="primary" onClick={() => void reload()}>
              Try again
            </Button>
          }
        />
      </AppShell>
    );
  }

  switch (route) {
    case '/items':
      return <ItemsPage />;
    case '/stores':
      return <StoresPage />;
    default:
      return <ListPage />;
  }
}

export default function App() {
  return (
    <AppProvider>
      <Routes />
      <Toaster />
    </AppProvider>
  );
}
