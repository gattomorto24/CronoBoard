import { Dialog as D } from 'radix-ui';
import { Menu as MenuIcon, PanelLeftOpen } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import type { Route } from '@/app/router';
import { IconButton } from '@/components/ui/Button';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { t } from '@/lib/i18n';
import { setPreferences, usePreferences } from '@/stores/preferences';
import { useUi } from '@/stores/ui';
import { BoardsPage } from './BoardsPage';
import { Sidebar, SidebarContent } from './Sidebar';
import { useBoards, useFolders } from './useBoards';

const TemplatesPage = lazy(() => import('@/features/templates/TemplatesPage'));
const TransferPage = lazy(() => import('@/features/transfer/TransferPage'));

/** Opens the sidebar: as a drawer on small screens, back in place on large ones. */
export function SidebarToggle() {
  const collapsed = usePreferences((s) => s.sidebarCollapsed);
  const small = useMediaQuery('(max-width: 859px)');
  if (small) return <IconButton icon={MenuIcon} label={t('Open menu')} tooltip={false} className="-ml-1.5" onClick={() => useUi.setState({ sidebarDrawer: true })} />;
  return collapsed ? <IconButton icon={PanelLeftOpen} label={t('Show sidebar')} className="-ml-1.5" onClick={() => setPreferences({ sidebarCollapsed: false })} /> : null;
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-3">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <SidebarToggle />
        <h1 className="tighter min-w-0 truncate text-page font-semibold max-sm:text-[22px]">{title}</h1>
      </div>
      {children}
    </header>
  );
}

export function Dashboard({ route }: { route: Exclude<Route, { page: 'board' }> }) {
  const boards = useBoards();
  const folders = useFolders();
  const drawer = useUi((s) => s.sidebarDrawer);
  const main = useRef<HTMLElement>(null);
  const key = route.page === 'folder' ? route.id : route.page;
  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [key]);

  return (
    <div className="flex h-full bg-bg">
      <a
        href="#main"
        className="btn btn-primary fixed top-2 left-2 z-50 -translate-y-20 focus:translate-y-0"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        {t('Skip to content')}
      </a>
      <Sidebar boards={boards ?? []} folders={folders} current={route} />
      <D.Root open={drawer} onOpenChange={(open) => useUi.setState({ sidebarDrawer: open })}>
        <D.Portal>
          <D.Overlay className="scrim anim-fade" />
          <D.Content className="drawer fixed inset-y-0 left-0 z-[61] w-[min(300px,86vw)] bg-surface shadow-[var(--shadow-4)] outline-none" aria-describedby={undefined}>
            <D.Title className="sr-only">{t('Navigation')}</D.Title>
            <SidebarContent boards={boards ?? []} folders={folders} current={route} />
          </D.Content>
        </D.Portal>
      </D.Root>
      <main ref={main} id="main" tabIndex={-1} className="min-w-0 flex-1 overflow-y-auto outline-none">
        <div className="mx-auto w-full max-w-[1320px] px-8 pt-[calc(28px+env(safe-area-inset-top))] pb-20 max-md:px-5 max-md:pt-[calc(16px+env(safe-area-inset-top))]">
          <Suspense fallback={null}>
            {route.page === 'templates' ? <TemplatesPage /> : route.page === 'transfer' ? <TransferPage boards={boards ?? []} /> : boards && <BoardsPage key={key} route={route} boards={boards} folders={folders} />}
          </Suspense>
        </div>
      </main>
    </div>
  );
}
