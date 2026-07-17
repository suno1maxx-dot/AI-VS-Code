import React, { useEffect, useState } from 'react';
import type { HostToWebviewMessage } from '../../core/messages';
import { request } from '../hooks/useVscode';
import { Card, PageHeader, Spinner } from '../components/ui';

interface SettingDef {
  key: string;
  label: string;
  options?: string[];
  freeText?: boolean;
}

const SETTINGS: SettingDef[] = [
  { key: 'orchestration.mode', label: "Mode d'orchestration", options: ['single', 'multi', 'auto-router', 'expert-team', 'debate', 'code-review'] },
  { key: 'orchestration.autonomyLevel', label: "Niveau d'autonomie IA", options: ['ask-everything', 'ask-writes', 'autonomous'] },
  { key: 'fivem.preferredFramework', label: 'Framework préféré', options: ['auto', 'esx', 'qbcore', 'qbox', 'chimera', 'custom'] },
  { key: 'generation.style', label: 'Style de génération', options: ['production', 'commented', 'minimal'] },
  { key: 'logs.serverPath', label: 'Chemin log FXServer', freeText: true },
];

export function Settings() {
  const [values, setValues] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    request<Extract<HostToWebviewMessage, { type: 'settings/result' }>>(
      (requestId) => ({ type: 'settings/get', requestId }),
    )
      .then((m) => setValues(m.settings))
      .catch(() => setValues({}));
  }, []);

  const update = async (key: string, value: unknown) => {
    setValues((v) => ({ ...v, [key]: value }));
    await request((requestId) => ({ type: 'settings/update', requestId, key, value }));
  };

  const field = 'glass w-full rounded-lg bg-surface-800 px-3 py-2 text-sm text-white outline-none';

  return (
    <div>
      <PageHeader title="Settings" subtitle="Préférences du studio — les clés API vivent dans le Secret Storage" />
      {!values ? (
        <Spinner />
      ) : (
        <Card className="max-w-xl">
          <div className="space-y-4">
            {SETTINGS.map((setting) => (
              <div key={setting.key}>
                <label className="mb-1 block text-xs uppercase tracking-widest text-slate-400">
                  {setting.label}
                </label>
                {setting.options ? (
                  <select
                    className={field}
                    value={String(values[setting.key] ?? setting.options[0])}
                    onChange={(e) => void update(setting.key, e.target.value)}
                  >
                    {setting.options.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={field}
                    value={String(values[setting.key] ?? '')}
                    onChange={(e) => void update(setting.key, e.target.value)}
                  />
                )}
              </div>
            ))}
            <p className="text-xs leading-relaxed text-slate-500">
              Les clés API se gèrent depuis la page <b>AI Models</b> ou la commande{' '}
              <code className="text-neon-cyan">FiveM Architect: Set Provider API Key</code>. Elles sont
              stockées dans le trousseau système (VS Code Secret Storage), jamais dans settings.json.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}
