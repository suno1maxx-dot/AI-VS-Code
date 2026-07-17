import React, { useState } from 'react';
import type { ProjectMap } from '../../core/fivemTypes';
import type { HostToWebviewMessage } from '../../core/messages';
import { request } from '../hooks/useVscode';
import { Button, Card, Empty, PageHeader, Spinner, Stat } from '../components/ui';

export function ProjectAnalyzer() {
  const [map, setMap] = useState<ProjectMap | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analyze = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await request<Extract<HostToWebviewMessage, { type: 'project/result' }>>(
        (requestId) => ({ type: 'project/analyze', requestId }),
      );
      setMap(response.map);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Project Analyzer"
        subtitle="Framework, ressources, events, exports, dépendances"
        actions={<Button onClick={() => void analyze()} disabled={busy}>Analyser le projet</Button>}
      />
      {busy && <Spinner label="Scan du projet en cours…" />}
      {error && <Card><span className="text-sm text-neon-rose">{error}</span></Card>}
      {!map && !busy && !error && <Empty message="Lance une analyse pour construire la carte du projet." />}
      {map && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Framework" value={map.framework.framework} accent="text-neon-cyan" />
            <Stat label="Ressources" value={map.resources.length} />
            <Stat label="Lignes de code" value={map.totalLines.toLocaleString()} />
            <Stat
              label="Events orphelins"
              value={map.orphanEvents.length}
              accent={map.orphanEvents.length > 0 ? 'text-neon-amber' : 'text-neon-lime'}
            />
          </div>
          <Card title="Dépendances connues" className="mb-4">
            <div className="flex flex-wrap gap-2">
              {map.knownDependencies.length === 0 && (
                <span className="text-sm text-slate-500">Aucune dépendance connue détectée.</span>
              )}
              {map.knownDependencies.map((dep) => (
                <span key={dep} className="rounded-md border border-neon-violet/30 bg-neon-violet/10 px-2 py-1 font-mono text-xs text-neon-violet">
                  {dep}
                </span>
              ))}
            </div>
          </Card>
          <Card title={`Ressources (${map.resources.length})`} className="mb-4">
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="pb-2">Ressource</th>
                    <th className="pb-2">Events</th>
                    <th className="pb-2">Exports</th>
                    <th className="pb-2">NUI</th>
                    <th className="pb-2">SQL</th>
                    <th className="pb-2">Lignes</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-slate-300">
                  {map.resources.map((r) => (
                    <tr key={r.name} className="border-t border-white/5">
                      <td className="py-1.5 text-white">{r.name}</td>
                      <td>{r.registeredEvents.length}↓ {r.triggeredEvents.length}↑</td>
                      <td>{r.exports.length}</td>
                      <td>{r.manifest.uiPage ? '✓' : '—'}</td>
                      <td>{r.sqlFiles.length || '—'}</td>
                      <td>{r.lineCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          {map.orphanEvents.length > 0 && (
            <Card title="Events déclenchés mais jamais enregistrés">
              <div className="max-h-64 space-y-1 overflow-y-auto font-mono text-xs text-slate-300">
                {map.orphanEvents.map((ev, i) => (
                  <div key={i}>
                    <span className="text-neon-amber">{ev.name}</span>{' '}
                    <span className="text-slate-500">— {ev.file}:{ev.line} ({ev.side})</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
