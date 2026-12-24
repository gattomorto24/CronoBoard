import { FileQuestion, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { navigate } from '@/app/router';
import { Button } from '@/components/ui/Button';
import { refreshThumbnail } from '@/features/boards/thumbnails';
import { BoardCanvas } from '@/features/canvas/BoardCanvas';
import { boundsOf } from '@/features/canvas/logic/bounds';
import { contentCamera, revealElements } from '@/features/commands/actions';
import { useEditorShortcuts } from '@/features/commands/useEditorShortcuts';
import { loadTextEditor, watchTextEntry } from '@/features/text/entry';
import { FormatBar } from '@/features/text/FormatBar';
import { t } from '@/lib/i18n';
import { releasePdfs } from '@/services/pdfRelease';
import { announceChange, onRemoteChange } from '@/services/tabs';
import { releaseAssetUrls } from '@/storage/assets';
import { loadBoard, updateBoard } from '@/storage/boards';
import { saveSnapshot } from '@/storage/snapshots';
import { autosaver, closeEditor, lookup, openEditor, patchBoard, reloadElements, select, useEditor } from '@/stores/editor';
import { setPreferences, usePreferences } from '@/stores/preferences';
import { setTool } from '@/stores/tools';
import { openDialog, toast, useUi } from '@/stores/ui';
import { setCamera, useViewport } from '@/stores/viewport';
import type { Id } from '@/types/model';
import { Inspector } from '../inspector/Inspector';
import { FindBar } from './FindBar';
import { Navigator } from './Navigator';
import { Toolbar } from './Toolbar';
import { TopBar } from './TopBar';

const SNAPSHOT_EVERY = 5 * 60_000;
const PHONE_ZOOM = 0.6;

/** Puts the camera where the board was left, or on its content the first time. */
function placeCamera(): void {
  const { board } = useEditor.getState();
  if (board?.viewport) return setCamera(board.viewport);
  const { width, height } = useViewport.getState();
  const zoom = usePreferences.getState().defaultZoom;
  const camera = contentCamera({ padding: 88, maxZoom: Math.min(1.1, zoom) }) ?? { x: width / 2, y: height / 2, zoom };
  // On a phone a whole board is too small to read: start from its top left corner instead.
  const bounds = width < 640 && camera.zoom < PHONE_ZOOM ? boundsOf(Object.values(useEditor.getState().elements), lookup) : null;
  setCamera(bounds ? { x: 20 - bounds.x * PHONE_ZOOM, y: 76 - bounds.y * PHONE_ZOOM, zoom: PHONE_ZOOM } : camera);
}

function Workspace({ focus }: { focus: Id | undefined }) {
  const id = useEditor((s) => s.board!.id);
  useEditorShortcuts();

  useEffect(watchTextEntry, []);

  useEffect(() => {
    // Ready before the first double click, without slowing the board down.
    const timer = setTimeout(() => void loadTextEditor().catch(() => undefined), 300);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    placeCamera();
    // Remember the camera without counting it as an edit.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = useViewport.subscribe((v, prev) => {
      if (v.moving || (v.x === prev.x && v.y === prev.y && v.zoom === prev.zoom && v.moving === prev.moving)) return;
      clearTimeout(timer);
      timer = setTimeout(() => patchBoard({ viewport: { x: v.x, y: v.y, zoom: v.zoom } }, true), 600);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [id]);

  useEffect(() => {
    if (!focus || !lookup(focus)) return;
    select([focus]);
    revealElements([focus]);
  }, [focus]);

  // Versions: one every few minutes of actual work, plus one when leaving.
  useEffect(() => {
    let kept = useEditor.getState().revision;
    const keep = async () => {
      const { revision, elements, board } = useEditor.getState();
      if (board?.id !== id || revision === kept || !Object.keys(elements).length) return;
      kept = revision;
      await saveSnapshot(id, Object.values(elements), 'auto').catch((e: unknown) => console.warn('Version not stored', e));
    };
    const timer = setInterval(() => void keep(), SNAPSHOT_EVERY);
    const onHide = () => {
      if (document.visibilityState === 'hidden') autosaver()?.emergencyFlush();
    };
    const onLeave = () => autosaver()?.emergencyFlush();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onLeave);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onLeave);
      void keep();
    };
  }, [id]);

  // Other tabs with the same board follow along.
  useEffect(() => {
    let last = useEditor.getState().revision;
    const stop = useEditor.subscribe((s, prev) => {
      if (s.saveStatus === 'saved' && prev.saveStatus !== 'saved' && s.revision !== last) {
        last = s.revision;
        announceChange(id);
      }
    });
    const off = onRemoteChange(id, async () => {
      // Changes made here are written first. Saves are per element, so both sides survive.
      let fresh: Awaited<ReturnType<typeof loadBoard>>;
      do {
        await autosaver()?.flush();
        if (useEditor.getState().saveStatus === 'error') return;
        fresh = await loadBoard(id);
        if (!fresh || useEditor.getState().board?.id !== id) return;
      } while (autosaver()?.pending);
      reloadElements(fresh.elements, { ...fresh.board, viewport: useEditor.getState().board!.viewport });
      last = useEditor.getState().revision;
    });
    return () => {
      stop();
      off();
    };
  }, [id]);

  // A failed save is too important for the small indicator alone.
  useEffect(
    () =>
      useEditor.subscribe((s, prev) => {
        if (s.saveError === prev.saveError || !s.saveError) return;
        toast('error', s.saveError === 'quota' ? t('Browser storage is full. New changes are not being saved.') : t('Your last changes could not be saved. CronoBoard keeps trying.'), {
          id: 'save-error',
          duration: Infinity,
          action: s.saveError === 'quota' ? { label: t('Manage storage'), run: () => openDialog({ kind: 'settings', section: 'storage' }) } : { label: t('Retry'), run: () => void autosaver()?.flush() },
        });
      }),
    [],
  );

  return (
    <main className="absolute inset-0 overflow-hidden">
      <h1 className="sr-only">{t('Board editor')}</h1>
      <BoardCanvas />
      <TopBar />
      <FindBar />
      <FormatBar />
      <Inspector />
      <Navigator />
      <Toolbar />
    </main>
  );
}

const Message = ({ icon: Icon, title, text, children }: { icon: typeof FileQuestion; title: string; text: string; children: ReactNode }) => (
  <main className="grid h-full place-items-center bg-canvas p-6">
    <div className="max-w-sm text-center">
      <Icon size={28} strokeWidth={1.5} className="mx-auto mb-4 text-ink-3" aria-hidden />
      <h1 className="tight text-section font-semibold">{title}</h1>
      <p className="mt-1.5 text-body text-ink-2">{text}</p>
      <div className="mt-5 flex justify-center gap-2">{children}</div>
    </div>
  </main>
);

export default function EditorPage({ id, focus }: { id: Id; focus?: Id | undefined }) {
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setState('loading');
    loadBoard(id).then(
      (data) => {
        if (!alive) return;
        if (!data || data.board.trashedAt) return setState('missing');
        openEditor(data.board, data.elements);
        document.title = `${data.board.name} – CronoBoard`;
        setPreferences({ lastBoardId: id });
        void updateBoard(id, { openedAt: Date.now() });
        setState('ready');
      },
      (error: unknown) => {
        console.error(error);
        if (alive) setState('error');
      },
    );
    return () => {
      alive = false;
      const touched = useEditor.getState().revision > 0;
      setTool('select');
      useUi.setState({ findOpen: false, inspectorOpen: false });
      void closeEditor().then(() => {
        releaseAssetUrls();
        releasePdfs();
        if (touched) void refreshThumbnail(id);
      });
    };
  }, [id, attempt]);

  const name = useEditor((s) => s.board?.name);
  useEffect(() => {
    if (name) document.title = `${name} – CronoBoard`;
    return () => {
      document.title = 'CronoBoard';
    };
  }, [name]);

  const home = (
    <Button variant="primary" onClick={() => navigate({ page: 'home' })}>
      {t('Back to boards')}
    </Button>
  );
  if (state === 'missing') {
    return (
      <Message icon={FileQuestion} title={t('This board is not here')} text={t('It may have been deleted, moved to the trash, or created in another browser.')}>
        {home}
      </Message>
    );
  }
  if (state === 'error') {
    return (
      <Message icon={TriangleAlert} title={t('The board could not be opened')} text={t('The browser did not return the saved data. Nothing has been deleted.')}>
        <Button onClick={() => setAttempt((n) => n + 1)}>{t('Try again')}</Button>
        {home}
      </Message>
    );
  }
  if (state === 'loading') return <div className="h-full bg-canvas" role="status" aria-label={t('Opening board…')} />;
  return <Workspace focus={focus} />;
}
