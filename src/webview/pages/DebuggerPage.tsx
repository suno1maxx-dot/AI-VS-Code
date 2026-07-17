import React, { useState } from 'react';
import type { ParsedServerError } from '../../core/fivemTypes';
import { post, request, useHostMessages } from '../hooks/useVscode';
import { Button, Card, Empty, PageHeader } from '../components/ui';

const KIND_COLORS: Record<ParsedServerError['kind'], string> = {
  lua: 'text-neon-cyan',
  js: 'text-neon-amber',
  sql: 'text-neon-rose',
  export: 'text-neon-violet',
  event: 'text-orange-300',
  dependency: 'text-neon-lime',
  unknown: 'text-slate-400',
};

export function DebuggerPage() {
  const [errors, setErrors] = useState<ParsedServerError[]>([]);
  const [watching, setWatching] = useState(false);

  useHostMessages((message) => {
    if (message.type === 'logs/error') {
      setErrors((prev) => [message.error, ...prev].slice(0, 200));
    }
  });

  const startWatch = async () => {
    await request((requestId) => ({ type: 'logs/watch', requestId }));
    setWatching(true);
  };

  return (
    <div>
      <PageHeader
        title="Debugger"
        subtitle="Logs FXServer → erreurs Lua/JS/SQL/exports/events structurées"
        actions={
          <Button onClick={() => void startWatch()} disabled={watching}>
            {watching ? 'Watching…' : 'Watch FXServer logs'}
          </Button>
        }
      />
      {errors.length === 0 ? (
        <Empty message="Aucune erreur capturée. Lance le watcher puis démarre ton serveur FXServer." />
      ) : (
        <div className="space-y-3">
          {errors.map((error, i) => (
            <Card key={i}>
              <div className="flex items-center gap-3">
                <span className={`font-mono text-xs font-bold uppercase ${KIND_COLORS[error.kind]}`}>
                  {error.kind}
                </span>
                {error.resource && (
                  <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                    {error.resource}
                  </span>
                )}
                {error.file && (
                  <span className="font-mono text-[11px] text-slate-500">
                    {error.file}:{error.line ?? '?'}
                  </span>
                )}
              </div>
              <p className="mt-2 font-mono text-xs leading-relaxed text-slate-200">{error.message}</p>
              <div className="mt-3">
                <Button
                  variant="ghost"
                  onClick={() =>
                    post({
                      type: 'chat/send',
                      requestId: `fix_${Date.now()}`,
                      prompt: `Explique et corrige cette erreur FXServer :\n${error.raw}`,
                      mode: 'auto-router',
                    })
                  }
                >
                  🤖 Demander une correction à l'IA
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
