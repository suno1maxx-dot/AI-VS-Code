import React, { useCallback, useEffect, useState } from 'react';
import type { ProviderId, ProviderStatus } from '../../core/aiTypes';
import type { HostToWebviewMessage } from '../../core/messages';
import { request } from '../hooks/useVscode';
import { Button, Card, PageHeader, Spinner } from '../components/ui';

type ListResult = Extract<HostToWebviewMessage, { type: 'providers/list/result' }>;

export function AIModels() {
  const [providers, setProviders] = useState<ProviderStatus[] | null>(null);
  const [testResult, setTestResult] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(() => {
    request<ListResult>((requestId) => ({ type: 'providers/list', requestId }))
      .then((m) => setProviders(m.providers))
      .catch(() => setProviders([]));
  }, []);

  useEffect(refresh, [refresh]);

  const act = async (id: ProviderId, fn: () => Promise<unknown>) => {
    setBusy(id);
    try {
      await fn();
    } finally {
      setBusy(null);
      refresh();
    }
  };

  return (
    <div>
      <PageHeader
        title="AI Providers"
        subtitle="Clés API, priorités, consommation — plusieurs modèles actifs simultanément"
      />
      {!providers ? (
        <Spinner label="Chargement des providers…" />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {providers.map((p) => (
            <Card key={p.id} className={p.enabled ? 'border-neon-cyan/30' : ''}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{p.label}</span>
                    <span
                      className={`h-2 w-2 rounded-full ${p.enabled && p.hasApiKey ? 'bg-neon-lime' : p.hasApiKey ? 'bg-neon-amber' : 'bg-slate-600'}`}
                      title={p.enabled ? 'active' : 'inactive'}
                    />
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-slate-400">
                    {p.models.join(' · ') || 'no models'}
                  </div>
                  <div className="mt-2 flex gap-4 font-mono text-[11px] text-slate-500">
                    <span>{p.usage.requests} req</span>
                    <span>{p.usage.inputTokens + p.usage.outputTokens} tok</span>
                    <span className="text-neon-amber">${p.usage.estimatedCostUsd.toFixed(4)}</span>
                    <span>prio {p.priority}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      disabled={busy === p.id}
                      onClick={() =>
                        act(p.id, () =>
                          request((requestId) => ({ type: 'providers/setKey', requestId, providerId: p.id })),
                        )
                      }
                    >
                      {p.hasApiKey ? 'Key ✓' : 'Set key'}
                    </Button>
                    <Button
                      variant={p.enabled ? 'danger' : 'primary'}
                      disabled={busy === p.id}
                      onClick={() =>
                        act(p.id, () =>
                          request((requestId) => ({
                            type: 'providers/toggle',
                            requestId,
                            providerId: p.id,
                            enabled: !p.enabled,
                          })),
                        )
                      }
                    >
                      {p.enabled ? 'Disable' : 'Enable'}
                    </Button>
                  </div>
                  <Button
                    variant="ghost"
                    disabled={busy === p.id || !p.hasApiKey}
                    onClick={() =>
                      act(p.id, async () => {
                        const r = await request<Extract<HostToWebviewMessage, { type: 'providers/test/result' }>>(
                          (requestId) => ({ type: 'providers/test', requestId, providerId: p.id }),
                        );
                        setTestResult((prev) => ({ ...prev, [p.id]: `${r.ok ? '✅' : '❌'} ${r.detail}` }));
                      })
                    }
                  >
                    {busy === p.id ? '…' : 'Test'}
                  </Button>
                </div>
              </div>
              {testResult[p.id] && (
                <div className="mt-3 rounded-lg bg-black/30 p-2 font-mono text-[11px] text-slate-300">
                  {testResult[p.id]}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
