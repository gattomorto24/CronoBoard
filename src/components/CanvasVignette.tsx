import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import { cssColor } from '@/design-system/tokens';
import { t } from '@/lib/i18n';

const appear = (delay: number, rotate = 0) => ({
  initial: { opacity: 0, y: 8, rotate },
  animate: { opacity: 1, y: 0, rotate },
  transition: { duration: 0.32, delay, ease: [0.22, 0.8, 0.3, 1] as const },
});

const Row = ({ done, children }: { done?: boolean; children: string }) => (
  <span className="flex items-center gap-2">
    <span className={`grid size-3.5 place-items-center rounded-xs border ${done ? 'border-accent bg-accent text-on-accent' : 'border-line-strong'}`}>{done && <Check size={9} strokeWidth={4} />}</span>
    <span className={done ? 'text-ink-3 line-through' : ''}>{children}</span>
  </span>
);

/** A few real-looking pieces of a board. Used where there is no content to show yet. */
export function CanvasVignette({ className = '' }: { className?: string }) {
  return (
    <div className={`relative h-[212px] w-[400px] text-left text-[12px] leading-[18px] ${className}`} aria-hidden>
      <svg className="absolute inset-0 overflow-visible" width="400" height="212" fill="none">
        <motion.path
          d="M136 74C172 74 160 44 196 44"
          stroke={cssColor('gray')}
          strokeWidth="1.75"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.4, delay: 0.34 }}
        />
        <motion.path
          d="M136 90C182 90 176 140 222 140"
          stroke={cssColor('gray')}
          strokeWidth="1.75"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.4, delay: 0.42 }}
        />
        <motion.path
          d="M38 176c14-10 20-10 24 0s12 8 18-2 14-10 18 0 10 8 22-4"
          stroke={cssColor('accent')}
          strokeWidth="3"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.5, delay: 0.6 }}
        />
      </svg>
      <motion.div {...appear(0.02, -2)} className="sticky absolute! top-6 left-2 h-[112px]! w-[128px]! p-3.5!" data-shadow="true" style={{ background: '#FFF1A8', color: '#17171A' }}>
        <strong className="font-semibold">{t('A thought')}</strong>
        <span className="mt-1 opacity-75">{t('Write it down before it gets away.')}</span>
      </motion.div>
      <motion.div
        {...appear(0.16)}
        className="absolute top-5 left-[200px] rounded-[12px] border-[1.5px] px-4 py-3 font-medium text-ink"
        style={{ background: cssColor('blue-soft'), borderColor: cssColor('blue') }}
      >
        {t('Connect it')}
      </motion.div>
      <motion.div {...appear(0.26)} className="card-el absolute top-[92px] left-[226px] flex w-[168px]! flex-col gap-1.5 p-3.5">
        <span className="font-semibold">{t('Make it real')}</span>
        <Row done>{t('Sketch')}</Row>
        <Row done>{t('Share it')}</Row>
        <Row>{t('Build')}</Row>
      </motion.div>
    </div>
  );
}
