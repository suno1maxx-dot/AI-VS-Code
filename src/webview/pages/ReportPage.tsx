import React, { useState } from 'react';
import type { AnalysisReport } from '../../core/fivemTypes';
import type { HostToWebviewMessage, WebviewToHostMessage } from '../../core/messages';
import { request } from '../hooks/useVscode';
import { Button, Card, Empty, PageHeader, SeverityBadge, Spinner, Stat } from '../components/ui';

/** Shared page for the Security Auditor and the Performance Optimizer. */
export function ReportPage(props: {
  title: string;
  subtitle: string;
  actionLabel: string;
  messageType: 'security/audit' | 'performance/analyze';
}) {
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await request<Extract<HostToWebviewMessage, { type: 'report/result' }>>(
        (requestId) => ({ type: props.messageType, requestId }) as WebviewToHostMessage,
      );
      setReport(response.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={props.title}
        subtitle={props.subtitle}
        actions={<Button onClick={() => void run()} disabled={busy}>{props.actionLabel}</Button>}
      />
      {busy && <Spinner label="Analyse en cours…" />}
      {error && <Card><span className="text-sm text-neon-rose">{error}</span></Card>}
      {!report && !busy && !error && <Empty message="Lance l'analyse pour générer le rapport." />}
      {report && (
        <>
          <div className="mb-6 grid grid-cols-5 gap-3">
            <Stat label="Critical" value={report.summary.critical} accent="text-neon-rose" />
            <Stat label="High" value={report.summary.high} accent="text-orange-300" />
            <Stat label="Medium" value={report.summary.medium} accent="text-neon-amber" />
            <Stat label="Low" value={report.summary.low} accent="text-neon-lime" />
            <Stat label="Info" value={report.summary.info} accent="text-neon-cyan" />
          </div>
          {report.findings.length === 0 ? (
            <Card>
              <span className="text-sm text-neon-lime">✅ Aucun problème détecté par les règles statiques.</span>
            </Card>
          ) : (
            <div className="space-y-3">
              {report.findings.map((finding) => (
                <Card key={finding.id}>
                  <div className="flex items-center gap-3">
                    <SeverityBadge severity={finding.severity} />
                    <span className="text-sm font-semibold text-white">{finding.title}</span>
                    <span className="ml-auto font-mono text-[11px] text-slate-500">
                      {finding.file}:{finding.line}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{finding.detail}</p>
                  {finding.snippet && (
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-black/40 p-2 font-mono text-[11px] text-slate-300">
                      {finding.snippet}
                    </pre>
                  )}
                  {finding.suggestion && (
                    <p className="mt-2 text-xs text-neon-cyan">💡 {finding.suggestion}</p>
                  )}
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
