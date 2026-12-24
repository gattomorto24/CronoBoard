import { ArrowRight, Check, Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { navigate } from '@/app/router';
import { BoardPicture } from '@/components/BoardPicture';
import { CanvasVignette } from '@/components/CanvasVignette';
import { LogoMark, LogoWord } from '@/components/layout/Logo';
import { Button } from '@/components/ui/Button';
import { newBoard } from '@/features/boards/boardActions';
import { startFromTemplate } from '@/features/templates/actions';
import { builtInTemplates } from '@/features/templates/library';
import { t } from '@/lib/i18n';
import { requestPersistence } from '@/storage/quota';
import { db } from '@/storage/db';
import { setPreferences, usePreferences } from '@/stores/preferences';
import type { ThemeMode } from '@/types/model';

const STEPS = 3;
const CHOICES = ['mind-map', 'study-notes', 'weekly-planner', 'kanban', 'moodboard'];

const finish = () => {
  setPreferences({ onboarded: true });
  void requestPersistence().catch(() => false);
};

/** A window of the app in miniature, painted with the real tokens of each theme. */
function ThemeSketch({ mode }: { mode: 'light' | 'dark' }) {
  const c = mode === 'light' ? { bg: '#FAFAFC', bar: '#FFFFFF', line: '#E2E2E7', ink: '#17171A', soft: '#C9C9D1' } : { bg: '#17171A', bar: '#202024', line: '#34343A', ink: '#F5F5F7', soft: '#5A5A64' };
  return (
    <svg viewBox="0 0 160 100" className="size-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="160" height="100" fill={c.bg} />
      <rect width="160" height="13" fill={c.bar} />
      <rect y="13" width="160" height=".8" fill={c.line} />
      <rect x="8" y="5" width="26" height="3" rx="1.5" fill={c.ink} opacity=".8" />
      <rect x="22" y="30" width="34" height="34" rx="4" fill="#FFF1A8" />
      <rect x="27" y="37" width="20" height="2.6" rx="1.3" fill="#17171A" opacity=".75" />
      <rect x="27" y="43" width="24" height="2.6" rx="1.3" fill="#17171A" opacity=".35" />
      <path d="M58 47C72 47 72 38 86 38" stroke={c.soft} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <rect x="88" y="28" width="48" height="20" rx="5" fill={c.bar} stroke={mode === 'light' ? '#3478F6' : '#5B96FF'} strokeWidth="1.2" />
      <rect x="97" y="36.6" width="30" height="2.8" rx="1.4" fill={c.ink} opacity=".7" />
      <rect x="52" y="84" width="56" height="9" rx="4.5" fill={c.bar} stroke={c.line} strokeWidth=".8" />
      <rect x="56" y="86.4" width="4.4" height="4.4" rx="1.4" fill={mode === 'light' ? '#3478F6' : '#5B96FF'} />
      {[65, 73, 81, 89, 97].map((x) => (
        <rect key={x} x={x} y="86.8" width="3.6" height="3.6" rx="1.2" fill={c.soft} />
      ))}
    </svg>
  );
}

function ThemeChoice() {
  const theme = usePreferences((s) => s.theme);
  const options: { value: ThemeMode; label: string }[] = [
    { value: 'light', label: t('Light') },
    { value: 'dark', label: t('Dark') },
    { value: 'system', label: t('System') },
  ];
  return (
    <div className="grid w-full max-w-xl grid-cols-3 gap-4 max-sm:max-w-xs max-sm:grid-cols-1 max-sm:gap-3" role="radiogroup" aria-label={t('Appearance')}>
      {options.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          className={`overflow-hidden rounded-card border-[1.5px] bg-surface text-left transition-[border-color,box-shadow] duration-140 ${theme === value ? 'border-accent shadow-[0_0_0_3px_var(--accent-soft-2)]' : 'border-line hover:border-line-strong'}`}
          onClick={() => setPreferences({ theme: value })}
        >
          <span className="relative block aspect-[16/10] overflow-hidden max-sm:aspect-[16/6]">
            {value === 'system' ? (
              <>
                <span className="absolute inset-0">
                  <ThemeSketch mode="light" />
                </span>
                <span className="absolute inset-0 [clip-path:polygon(58%_0,100%_0,100%_100%,42%_100%)]">
                  <ThemeSketch mode="dark" />
                </span>
              </>
            ) : (
              <ThemeSketch mode={value} />
            )}
          </span>
          <span className="flex items-center justify-between border-t border-line px-3 py-2.5 text-small font-medium">
            {label}
            <span className={`grid size-4.5 place-items-center rounded-full ${theme === value ? 'bg-accent text-on-accent' : 'border border-line-strong'}`}>{theme === value && <Check size={11} strokeWidth={3.2} aria-hidden />}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

function StartChoice() {
  const [busy, setBusy] = useState(false);
  const templates = builtInTemplates();
  const start = (run: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    void run().then(finish);
  };
  return (
    <div className="grid w-full max-w-3xl grid-cols-3 gap-4 max-sm:grid-cols-2 max-sm:gap-3">
      <button type="button" disabled={busy} className="group text-left" onClick={() => start(() => newBoard())}>
        <span className="grid aspect-[16/10] place-items-center rounded-card border-[1.5px] border-dashed border-line-strong bg-canvas transition-colors duration-120 group-hover:border-accent group-hover:text-accent-ink">
          <Plus size={22} strokeWidth={1.7} aria-hidden />
        </span>
        <span className="mt-2 block text-small font-medium">{t('Blank Canvas')}</span>
      </button>
      {CHOICES.map((id) => {
        const template = templates.find((x) => x.id === `builtin-${id}`)!;
        return (
          <button key={id} type="button" disabled={busy} className="group text-left" onClick={() => start(() => startFromTemplate(template))}>
            <BoardPicture elements={template.elements} className="rounded-card border border-line transition-[border-color,box-shadow] duration-150 group-hover:border-line-strong group-hover:shadow-[var(--shadow-2)]" />
            <span className="mt-2 block text-small font-medium">{template.name}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (step) heading.current?.focus();
  }, [step]);

  const openTour = async () => {
    const board = (await db.boards.toArray()).sort((a, b) => a.createdAt - b.createdAt)[0];
    finish();
    if (board) navigate({ page: 'board', id: board.id });
  };

  const titles = [t('Welcome to CronoBoard'), t('Choose your appearance'), t('Make it yours')];
  const texts = [t('A space for everything on your mind.'), t('You can change it at any time in Settings.'), t('Start from a layout, or from nothing at all.')];

  return (
    <main className="flex h-full flex-col overflow-y-auto bg-bg">
      <header className="flex h-16 shrink-0 items-center justify-between px-6 pt-[env(safe-area-inset-top)] max-sm:px-4">
        <span className="flex items-center gap-2">
          <LogoMark size={24} />
          <LogoWord className="text-card" />
        </span>
        <Button variant="ghost" onClick={finish}>
          {t('Skip')}
        </Button>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.section
            key={step}
            className="flex w-full flex-col items-center"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.12 } }}
            transition={{ duration: 0.24, ease: [0.22, 0.8, 0.3, 1] }}
          >
            {step === 0 && <CanvasVignette className="mb-10 max-sm:-mx-10 max-sm:scale-[0.84]" />}
            <h1 ref={heading} tabIndex={-1} className="font-[650] tighter text-center text-display outline-none max-sm:text-[27px] max-sm:leading-9">
              {titles[step]}
            </h1>
            <p className="mt-2 mb-9 text-center text-card text-ink-2">{texts[step]}</p>
            {step === 1 && <ThemeChoice />}
            {step === 2 && <StartChoice />}
          </motion.section>
        </AnimatePresence>
      </div>
      <footer className="mx-auto grid w-full max-w-3xl shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 px-6 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] max-sm:px-4">
        <span>{step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>{t('Back')}</Button>}</span>
        <span className="flex gap-1.5" role="img" aria-label={t('Step {n} of {total}', { n: step + 1, total: STEPS })}>
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${i === step ? 'w-5 bg-accent' : 'w-1.5 bg-line-strong'}`} />
          ))}
        </span>
        <span className="flex justify-end">
          {step < STEPS - 1 ? (
            <Button variant="primary" onClick={() => setStep(step + 1)}>
              {t('Continue')}
              <ArrowRight size={15} aria-hidden />
            </Button>
          ) : (
            <Button onClick={() => void openTour()}>{t('Take the tour')}</Button>
          )}
        </span>
      </footer>
    </main>
  );
}
