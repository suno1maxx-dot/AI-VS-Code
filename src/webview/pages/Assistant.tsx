import React, { useRef, useState } from 'react';
import type { OrchestrationMode, OrchestrationResult } from '../../core/aiTypes';
import type { HostToWebviewMessage } from '../../core/messages';
import { request } from '../hooks/useVscode';
import { Card, PageHeader, Spinner } from '../components/ui';

interface Turn {
  role: 'user' | 'assistant';
  content: string;
  meta?: string;
}

const MODES: Array<{ id: OrchestrationMode; label: string }> = [
  { id: 'auto-router', label: 'Auto Router' },
  { id: 'single', label: 'Single Model' },
  { id: 'multi', label: 'Multi Model' },
  { id: 'expert-team', label: 'Expert Team' },
  { id: 'debate', label: 'Debate' },
  { id: 'code-review', label: 'Code Review' },
];

export function Assistant() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [mode, setMode] = useState<OrchestrationMode>('auto-router');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const send = async () => {
    const prompt = input.trim();
    if (!prompt || busy) return;
    setInput('');
    setBusy(true);
    setTurns((t) => [...t, { role: 'user', content: prompt }]);
    try {
      const response = await request<Extract<HostToWebviewMessage, { type: 'chat/result' }>>(
        (requestId) => ({ type: 'chat/send', requestId, prompt, mode }),
      );
      const result: OrchestrationResult = response.result;
      setTurns((t) => [
        ...t,
        {
          role: 'assistant',
          content: result.final,
          meta: `${result.mode} · ${result.candidates.length} candidat(s) · $${result.totalCostUsd.toFixed(4)} · ${(result.totalLatencyMs / 1000).toFixed(1)}s`,
        },
      ]);
    } catch (err) {
      setTurns((t) => [
        ...t,
        { role: 'assistant', content: `⚠️ ${err instanceof Error ? err.message : String(err)}` },
      ]);
    } finally {
      setBusy(false);
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: 1e9, behavior: 'smooth' }));
    }
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="FiveM Assistant"
        subtitle="Décris ton idée — l'équipe IA analyse, planifie et code"
        actions={
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as OrchestrationMode)}
            className="glass rounded-lg border-white/10 bg-surface-800 px-3 py-2 text-sm text-white"
          >
            {MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        }
      />
      <div ref={scrollRef} className="mb-4 flex-1 space-y-3 overflow-y-auto pr-1">
        {turns.length === 0 && (
          <Card>
            <p className="text-sm leading-relaxed text-slate-300">
              Exemples : <i>« Crée un système de garage premium pour QBCore avec NUI »</i>,{' '}
              <i>« Optimise mes boucles client »</i>, <i>« Audit sécurité de mon job police »</i>.
            </p>
          </Card>
        )}
        {turns.map((turn, i) => (
          <div
            key={i}
            className={`glass max-w-[92%] rounded-2xl p-4 ${
              turn.role === 'user'
                ? 'ml-auto border-neon-violet/30'
                : 'mr-auto border-neon-cyan/20'
            }`}
          >
            <div className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {turn.role === 'user' ? 'Toi' : 'AI Team'}
              {turn.meta && <span className="ml-2 font-normal normal-case">{turn.meta}</span>}
            </div>
            <pre className="whitespace-pre-wrap break-words font-mono text-[12.5px] leading-relaxed text-slate-200">
              {turn.content}
            </pre>
          </div>
        ))}
        {busy && <Spinner label={`Orchestration ${mode} en cours…`} />}
      </div>
      <div className="glass flex gap-2 rounded-2xl p-3">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          rows={2}
          placeholder="Décris ce que tu veux construire…"
          className="flex-1 resize-none bg-transparent text-sm text-white placeholder-slate-500 outline-none"
        />
        <button
          onClick={() => void send()}
          disabled={busy || !input.trim()}
          className="self-end rounded-lg bg-neon-cyan/20 px-4 py-2 text-sm font-semibold text-neon-cyan transition-all hover:bg-neon-cyan/30 disabled:opacity-40"
        >
          ➤
        </button>
      </div>
    </div>
  );
}
