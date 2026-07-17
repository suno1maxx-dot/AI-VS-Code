import React from 'react';
import type { FindingSeverity } from '../../core/fivemTypes';

/** Shared premium UI primitives for the Studio. */

export function Card(props: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`glass rounded-2xl p-5 ${props.className ?? ''}`}>
      {props.title && (
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-neon-cyan">
          {props.title}
        </h2>
      )}
      {props.children}
    </section>
  );
}

export function PageHeader(props: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">{props.title}</h1>
        {props.subtitle && <p className="mt-1 text-sm text-slate-400">{props.subtitle}</p>}
      </div>
      {props.actions}
    </header>
  );
}

export function Button(props: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  const variants = {
    primary:
      'bg-neon-cyan/15 text-neon-cyan border-neon-cyan/40 hover:bg-neon-cyan/25 shadow-glow',
    ghost: 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10',
    danger: 'bg-neon-rose/15 text-neon-rose border-neon-rose/40 hover:bg-neon-rose/25',
  };
  return (
    <button
      type={props.type ?? 'button'}
      disabled={props.disabled}
      onClick={props.onClick}
      className={`rounded-lg border px-4 py-2 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-40 ${variants[props.variant ?? 'primary']}`}
    >
      {props.children}
    </button>
  );
}

const SEVERITY_STYLES: Record<FindingSeverity, string> = {
  critical: 'bg-neon-rose/20 text-neon-rose border-neon-rose/50',
  high: 'bg-orange-400/15 text-orange-300 border-orange-400/40',
  medium: 'bg-neon-amber/15 text-neon-amber border-neon-amber/40',
  low: 'bg-neon-lime/10 text-neon-lime border-neon-lime/30',
  info: 'bg-neon-cyan/10 text-neon-cyan border-neon-cyan/30',
};

export function SeverityBadge({ severity }: { severity: FindingSeverity }) {
  return (
    <span
      className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${SEVERITY_STYLES[severity]}`}
    >
      {severity}
    </span>
  );
}

export function Stat(props: { label: string; value: string | number; accent?: string }) {
  return (
    <div className="glass rounded-xl px-4 py-3">
      <div className="text-[11px] uppercase tracking-widest text-slate-400">{props.label}</div>
      <div className={`mt-1 font-mono text-xl font-bold ${props.accent ?? 'text-white'}`}>
        {props.value}
      </div>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-slate-400">
      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-neon-cyan border-t-transparent" />
      {label ?? 'Working…'}
    </div>
  );
}

export function Empty({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-500">
      {message}
    </div>
  );
}
