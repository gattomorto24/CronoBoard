import { MotionConfig, motion } from 'motion/react';
import { lazy, Suspense, useEffect } from 'react';
import { ConfirmHost, PromptHost } from '@/components/feedback/Dialogs';
import { Toaster } from '@/components/feedback/Toaster';
import { TooltipProvider } from '@/components/ui/Tooltip';
import { Dashboard } from '@/features/dashboard/Dashboard';
import { resolveLanguage } from '@/lib/i18n';
import { usePreferences } from '@/stores/preferences';
import { closeDialog, openDialog, useUi } from '@/stores/ui';
import { ErrorBoundary } from './ErrorBoundary';
import { useRoute } from './router';

const EditorPage = lazy(() => import('@/features/editor/EditorPage'));
const Onboarding = lazy(() => import('@/features/onboarding/Onboarding'));
const CommandPalette = lazy(() => import('@/features/search/CommandPalette'));
const SettingsDialog = lazy(() => import('@/features/settings/SettingsDialog').then((m) => ({ default: m.SettingsDialog })));
const ShortcutsDialog = lazy(() => import('@/features/shortcuts/ShortcutsDialog').then((m) => ({ default: m.ShortcutsDialog })));
const ExportDialog = lazy(() => import('@/features/import-export/ExportDialog').then((m) => ({ default: m.ExportDialog })));
const VersionsDialog = lazy(() => import('@/features/versions/VersionsDialog').then((m) => ({ default: m.VersionsDialog })));
const SaveTemplateDialog = lazy(() => import('@/features/templates/SaveTemplateDialog').then((m) => ({ default: m.SaveTemplateDialog })));
const PdfDialog = lazy(() => import('@/features/pdf/PdfDialog').then((m) => ({ default: m.PdfDialog })));

function Dialogs() {
  const dialog = useUi((s) => s.dialog);
  const palette = useUi((s) => s.paletteOpen);
  return (
    <Suspense>
      {dialog?.kind === 'settings' && <SettingsDialog section={dialog.section} onClose={closeDialog} />}
      {dialog?.kind === 'shortcuts' && <ShortcutsDialog onClose={closeDialog} />}
      {dialog?.kind === 'export' && <ExportDialog scope={dialog.scope} onClose={closeDialog} />}
      {dialog?.kind === 'versions' && <VersionsDialog onClose={closeDialog} />}
      {dialog?.kind === 'save-template' && <SaveTemplateDialog onClose={closeDialog} />}
      {dialog?.kind === 'pdf' && <PdfDialog elementId={dialog.elementId} onClose={closeDialog} />}
      {palette && <CommandPalette />}
    </Suspense>
  );
}

/** Shortcuts that work on every screen. */
function useGlobalShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const ui = useUi.getState();
      const mod = e.ctrlKey || e.metaKey;
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!ui.confirmation && !ui.prompt) useUi.setState({ paletteOpen: !ui.paletteOpen, dialog: null });
      } else if (mod && e.key === ',') {
        e.preventDefault();
        openDialog({ kind: 'settings' });
      } else if (e.key === '?' && !mod && !typing && !ui.dialog && !ui.paletteOpen) {
        e.preventDefault();
        openDialog({ kind: 'shortcuts' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

function Screen() {
  const route = useRoute();
  const onboarded = usePreferences((s) => s.onboarded);
  useGlobalShortcuts();
  if (!onboarded && route.page !== 'board') {
    return (
      <Suspense fallback={null}>
        <Onboarding />
      </Suspense>
    );
  }
  const editor = route.page === 'board';
  return (
    <motion.div
      key={editor ? 'editor' : 'dashboard'}
      className="h-full"
      initial={{ opacity: 0, scale: editor ? 0.994 : 1.004 }}
      animate={{ opacity: 1, scale: 1, transitionEnd: { transform: 'none' } }}
      transition={{ duration: 0.2, ease: [0.22, 0.8, 0.3, 1] }}
    >
      {editor ? (
        <Suspense fallback={<div className="h-full bg-canvas" />}>
          <EditorPage key={route.id} id={route.id} focus={route.focus} />
        </Suspense>
      ) : (
        <Dashboard route={route} />
      )}
    </motion.div>
  );
}

export function App() {
  const language = usePreferences((s) => resolveLanguage(s.language));
  const reduced = usePreferences((s) => s.motion === 'reduced');
  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'user'}>
      <TooltipProvider>
        {/* `t` is a plain function, so a language change re-mounts the interface. */}
        <ErrorBoundary key={language}>
          <Screen />
          <Dialogs />
        </ErrorBoundary>
        <ConfirmHost />
        <PromptHost />
        <Toaster />
      </TooltipProvider>
    </MotionConfig>
  );
}
