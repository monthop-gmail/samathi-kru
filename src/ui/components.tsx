import type { ReactNode } from 'react';
import type { ProgressStatus } from '../engine/types';

export function Card({ title, hint, children, className = '', actions }: { title?: string; hint?: string; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={`rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5 ${className}`}>
      {(title || actions) && (
        <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            {title && <h3 className="text-base font-semibold">{title}</h3>}
            {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
          </div>
          {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export type Tone = 'neutral' | 'brand' | 'warn' | 'danger' | 'ok';
const TONES: Record<Tone, string> = {
  neutral: 'bg-subtle text-ink-2 border-line',
  brand: 'bg-brand-soft text-brand border-brand/20',
  warn: 'bg-accent-soft text-accent border-accent/30',
  danger: 'bg-danger-soft text-danger border-danger/30',
  ok: 'bg-ok-soft text-ok border-ok/30',
};

export function Badge({ tone = 'neutral', children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Notice({ tone = 'neutral', title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div className={`rounded-lg border p-3 text-sm ${TONES[tone]}`}>
      {title && <div className="mb-1 font-semibold">{title}</div>}
      <div className="text-ink-2">{children}</div>
    </div>
  );
}

export const STATUS_LABEL: Record<ProgressStatus, string> = {
  eligible: 'มีสิทธิสอบ',
  onTrack: 'ตามทัน',
  makeup: 'ต้องชดเชย',
  atRisk: 'เสี่ยงไม่ทัน',
  notEligible: 'ไม่มีสิทธิสอบ',
  review: 'เรียนทบทวน',
};
export const STATUS_TONE: Record<ProgressStatus, Tone> = { eligible: 'ok', onTrack: 'brand', makeup: 'warn', atRisk: 'danger', notEligible: 'danger', review: 'neutral' };
export const STATUS_BAR: Record<ProgressStatus, string> = { eligible: 'bg-ok', onTrack: 'bg-brand/45', makeup: 'bg-accent', atRisk: 'bg-danger', notEligible: 'bg-danger', review: 'bg-line-strong' };

export function StatusBadge({ status }: { status: ProgressStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

export function Stat({ label, value, sub, tone = 'neutral' }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  const color = { neutral: 'text-ink', brand: 'text-brand', warn: 'text-accent', danger: 'text-danger', ok: 'text-ok' }[tone];
  return (
    <div className="rounded-xl border border-line bg-surface p-4 shadow-sm">
      <div className="text-sm text-muted">{label}</div>
      <div className={`num mt-1 font-heading text-2xl font-bold ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = 'secondary',
  disabled,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  const styles = {
    primary: 'bg-brand text-white border-brand hover:bg-brand-hover',
    secondary: 'bg-surface text-ink border-line-strong hover:bg-subtle',
    danger: 'bg-surface text-danger border-danger/40 hover:bg-danger-soft',
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50 ${styles}`}
    >
      {children}
    </button>
  );
}

export const inputClass =
  'w-full min-h-10 rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-semibold text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

/** แถบสัดส่วนสถานะของนักศึกษาในสาขา */
export function StatusBar({ parts, total }: { parts: { status: ProgressStatus; n: number }[]; total: number }) {
  if (!total) return null;
  const label = parts.filter((p) => p.n).map((p) => `${STATUS_LABEL[p.status]} ${p.n}`).join(', ');
  return (
    <div className="flex h-2.5 w-full min-w-24 overflow-hidden rounded-full bg-subtle" role="img" aria-label={label} title={label}>
      {parts.filter((p) => p.n).map((p) => (
        <div key={p.status} className={STATUS_BAR[p.status]} style={{ width: `${(p.n / total) * 100}%` }} />
      ))}
    </div>
  );
}

export const th = 'px-2.5 py-2 font-semibold whitespace-nowrap';
export const td = 'px-2.5 py-2 align-top';
export const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
