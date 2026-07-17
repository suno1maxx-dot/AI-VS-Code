import React, { useEffect, useState } from 'react';
import { announceReady, post } from './hooks/useVscode';
import { AIModels } from './pages/AIModels';
import { Assistant } from './pages/Assistant';
import { Dashboard } from './pages/Dashboard';
import { DebuggerPage } from './pages/DebuggerPage';
import { ProjectAnalyzer } from './pages/ProjectAnalyzer';
import { ReportPage } from './pages/ReportPage';
import { ResourceGenerator } from './pages/ResourceGenerator';
import { Settings } from './pages/Settings';

const NAV: Array<{ id: string; label: string; icon: string }> = [
  { id: 'dashboard', label: 'Dashboard', icon: '◈' },
  { id: 'models', label: 'AI Models', icon: '⬡' },
  { id: 'analyzer', label: 'Project Analyzer', icon: '⌬' },
  { id: 'assistant', label: 'FiveM Assistant', icon: '✦' },
  { id: 'generator', label: 'Resource Generator', icon: '⚒' },
  { id: 'debugger', label: 'Debugger', icon: '⚠' },
  { id: 'optimizer', label: 'Optimizer', icon: '⚡' },
  { id: 'security', label: 'Security', icon: '⛨' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
];

export function App() {
  const [page, setPage] = useState(
    () => document.body.dataset.initialPage ?? 'dashboard',
  );

  useEffect(() => {
    announceReady();
  }, []);

  const navigate = (target: string) => {
    setPage(target);
    post({ type: 'navigate', page: target });
  };

  return (
    <div className="flex h-screen bg-transparent font-display text-slate-200">
      <nav className="glass m-3 flex w-52 shrink-0 flex-col rounded-2xl p-3">
        <div className="mb-6 px-2 pt-2">
          <div className="text-sm font-black uppercase tracking-widest text-white">
            FiveM <span className="text-neon-cyan">Architect</span>
          </div>
          <div className="text-[10px] uppercase tracking-[0.3em] text-slate-500">AI Studio</div>
        </div>
        <div className="flex-1 space-y-1">
          {NAV.map((item) => (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] transition-all ${
                page === item.id
                  ? 'bg-neon-cyan/15 font-semibold text-neon-cyan shadow-glow'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span className="w-4 text-center">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </div>
        <div className="px-2 pb-1 text-[10px] text-slate-600">v0.1.0 · multi-model engine</div>
      </nav>
      <main className="flex-1 overflow-y-auto p-6">
        {page === 'dashboard' && <Dashboard navigate={navigate} />}
        {page === 'models' && <AIModels />}
        {page === 'analyzer' && <ProjectAnalyzer />}
        {page === 'assistant' && <Assistant />}
        {page === 'generator' && <ResourceGenerator />}
        {page === 'debugger' && <DebuggerPage />}
        {page === 'optimizer' && (
          <ReportPage
            title="AI Performance Analyzer"
            subtitle="Wait(), threads, boucles, events réseau, NUI, SQL"
            actionLabel="Analyser les performances"
            messageType="performance/analyze"
          />
        )}
        {page === 'security' && (
          <ReportPage
            title="Security Auditor"
            subtitle="Trigger exploits, SQL injection, backdoors, validation serveur"
            actionLabel="Lancer l'audit"
            messageType="security/audit"
          />
        )}
        {page === 'settings' && <Settings />}
      </main>
    </div>
  );
}
