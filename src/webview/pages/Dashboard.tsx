import React, { useEffect, useState } from 'react';
import type { ProviderStatus } from '../../core/aiTypes';
import { request } from '../hooks/useVscode';
import { Card, PageHeader, Stat } from '../components/ui';

export function Dashboard({ navigate }: { navigate: (page: string) => void }) {
  const [providers, setProviders] = useState<ProviderStatus[]>([]);

  useEffect(() => {
    request<Extract<import('../../core/messages').HostToWebviewMessage, { type: 'providers/list/result' }>>(
      (requestId) => ({ type: 'providers/list', requestId }),
    )
      .then((m) => setProviders(m.providers))
      .catch(() => undefined);
  }, []);

  const active = providers.filter((p) => p.enabled && p.hasApiKey);
  const totalCost = providers.reduce((s, p) => s + p.usage.estimatedCostUsd, 0);
  const totalRequests = providers.reduce((s, p) => s + p.usage.requests, 0);

  const quickActions: Array<{ label: string; page: string; description: string }> = [
    { label: 'FiveM Assistant', page: 'assistant', description: 'Décris ton idée, l’équipe IA la construit.' },
    { label: 'Project Analyzer', page: 'analyzer', description: 'Carte du projet, framework, events, exports.' },
    { label: 'Resource Generator', page: 'generator', description: 'Scaffold complet : client/server/NUI/SQL.' },
    { label: 'Security Auditor', page: 'security', description: 'Exploits, injections SQL, backdoors.' },
    { label: 'Optimizer', page: 'optimizer', description: 'Threads, Wait(), events réseau, resmon.' },
    { label: 'Debugger', page: 'debugger', description: 'Logs FXServer → erreurs structurées.' },
  ];

  return (
    <div>
      <PageHeader
        title="FiveM Architect AI"
        subtitle="Studio de développement IA pour serveurs FiveM RP"
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Providers actifs" value={`${active.length}/${providers.length}`} accent="text-neon-cyan" />
        <Stat label="Requêtes IA" value={totalRequests} />
        <Stat label="Coût estimé" value={`$${totalCost.toFixed(3)}`} accent="text-neon-amber" />
        <Stat label="Modèles" value={active.reduce((s, p) => s + p.models.length, 0)} accent="text-neon-violet" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {quickActions.map((action) => (
          <button
            key={action.page}
            onClick={() => navigate(action.page)}
            className="glass group rounded-2xl p-5 text-left transition-all hover:border-neon-cyan/40 hover:shadow-glow"
          >
            <div className="text-sm font-semibold text-white group-hover:text-neon-cyan">
              {action.label}
            </div>
            <div className="mt-1 text-xs leading-relaxed text-slate-400">{action.description}</div>
          </button>
        ))}
      </div>
      {active.length === 0 && (
        <Card title="Premiers pas" className="mt-6">
          <p className="text-sm leading-relaxed text-slate-300">
            Aucun provider IA n'est actif. Ouvre la page <b>AI Models</b>, ajoute une clé API
            (stockée dans le trousseau système, jamais dans les settings), active le provider et
            teste la connexion.
          </p>
        </Card>
      )}
    </div>
  );
}
