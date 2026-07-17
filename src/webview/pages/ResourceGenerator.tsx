import React, { useState } from 'react';
import type { FrameworkId, ResourceGenerationOptions, ResourceKind } from '../../core/fivemTypes';
import type { HostToWebviewMessage } from '../../core/messages';
import { request } from '../hooks/useVscode';
import { Button, Card, PageHeader } from '../components/ui';

const KINDS: ResourceKind[] = ['job', 'ui', 'system', 'script', 'vehicle', 'mapping', 'clothing'];
const FRAMEWORKS: FrameworkId[] = ['esx', 'qbcore', 'qbox', 'custom'];

export function ResourceGenerator() {
  const [options, setOptions] = useState<ResourceGenerationOptions>({
    name: '',
    kind: 'system',
    framework: 'qbcore',
    description: '',
    withNui: false,
    withSql: true,
    withLocales: true,
  });
  const [created, setCreated] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof ResourceGenerationOptions>(key: K, value: ResourceGenerationOptions[K]) =>
    setOptions((o) => ({ ...o, [key]: value }));

  const generate = async () => {
    setBusy(true);
    setError(null);
    setCreated(null);
    try {
      const response = await request<Extract<HostToWebviewMessage, { type: 'resource/result' }>>(
        (requestId) => ({ type: 'resource/generate', requestId, options }),
      );
      setCreated(response.createdFiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const field = 'glass w-full rounded-lg bg-surface-800 px-3 py-2 text-sm text-white outline-none focus:border-neon-cyan/40';

  return (
    <div>
      <PageHeader title="Resource Generator" subtitle="Scaffold complet : fxmanifest, client, server, NUI, SQL, locales" />
      <Card className="max-w-2xl">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs uppercase tracking-widest text-slate-400">Nom</label>
            <input className={field} value={options.name} placeholder="mon-garage" onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs uppercase tracking-widest text-slate-400">Type</label>
              <select className={field} value={options.kind} onChange={(e) => set('kind', e.target.value as ResourceKind)}>
                {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-widest text-slate-400">Framework</label>
              <select className={field} value={options.framework} onChange={(e) => set('framework', e.target.value as FrameworkId)}>
                {FRAMEWORKS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs uppercase tracking-widest text-slate-400">Description</label>
            <textarea className={field} rows={2} value={options.description} placeholder="Système de garage avec stockage des véhicules…" onChange={(e) => set('description', e.target.value)} />
          </div>
          <div className="flex gap-5 text-sm text-slate-300">
            {([['withNui', 'NUI'], ['withSql', 'SQL'], ['withLocales', 'Locales']] as const).map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={options[key]}
                  onChange={(e) => set(key, e.target.checked)}
                  className="accent-cyan-400"
                />
                {label}
              </label>
            ))}
          </div>
          <Button onClick={() => void generate()} disabled={busy || !options.name}>
            {busy ? 'Génération…' : 'Générer la ressource'}
          </Button>
          {error && <p className="text-sm text-neon-rose">{error}</p>}
        </div>
      </Card>
      {created && (
        <Card title={`${created.length} fichiers créés`} className="mt-4 max-w-2xl">
          <ul className="space-y-1 font-mono text-xs text-neon-lime">
            {created.map((f) => <li key={f}>✓ {f}</li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}
