# FiveM Architect AI

**Studio de développement IA pour serveurs FiveM RP** — une extension VS Code professionnelle qui analyse, génère, débogue, optimise et sécurise votre projet FiveM en orchestrant plusieurs modèles IA simultanément.

L'équivalent d'un Cursor / Claude Code / GitHub Copilot, entièrement spécialisé dans l'écosystème FiveM (ESX Legacy, QB-Core, Qbox, frameworks custom, ox_lib, oxmysql, NUI…).

---

## Fonctionnalités

| Module | Description |
| --- | --- |
| **AI Providers** | 18 providers supportés (OpenAI, Anthropic, OpenRouter, Gemini, xAI, DeepSeek, Z.ai, Mistral, Cohere, Together, Fireworks, Groq, Azure OpenAI, AWS Bedrock, Ollama, LM Studio, vLLM, LocalAI). Clés API en Secret Storage, test de connexion, priorités, suivi tokens/coûts. |
| **AI Orchestrator** | 6 modes : Single, Multi (tous répondent, le meilleur score gagne), Auto Router (classification de tâche → provider spécialisé), Expert Team (architecte → codeur → optimiseur → auditeur), Debate, Code Review. Scoring déterministe + fusion. |
| **Project Analyzer** | Scan automatique : ressources, fxmanifest, framework détecté (ESX/QB/Qbox/Chimera/custom), graphe de dépendances, carte des events client/server, exports, events orphelins. |
| **Resource Generator** | Scaffold complet par type (job, ui, system, script, vehicle, mapping, clothing) et framework : `fxmanifest.lua`, client/server/shared, config, NUI glassmorphism, SQL paramétré, locales fr/en, README. |
| **Debugger** | Tail du log FXServer → erreurs structurées (Lua, JS, SQL, exports invalides, events non enregistrés, dépendances manquantes) + bouton « Ask AI to fix ». |
| **Optimizer** | Règles statiques resmon : `Wait(0)` en boucle, fan-out réseau, SQL en boucle, spam NUI, scans `GetGamePool` par frame, handlers dupliqués. |
| **Security Auditor** | Injection SQL par concaténation, backdoors (`load`/`PerformHttpRequest`), events économie exploitables, données sensibles broadcastées, secrets hardcodés, webhooks exposés. |
| **Memory System** | Mémoire projet persistante (architecture, conventions, préférences) + vector store local à similarité cosinus pour le rappel de contexte IA. |
| **MCP Server** | Serveur Model Context Protocol (stdio JSON-RPC) exposant lecture/écriture fichiers, terminal, git et parsing de logs — chaque action mutante est soumise à confirmation selon le niveau d'autonomie. |

## Démarrage

```bash
npm install
npm run build        # esbuild (extension + MCP + webview) + Tailwind
npm run typecheck    # tsc strict sur les deux tsconfig
```

Puis **F5** dans VS Code (Extension Development Host), ou packagez avec `vsce package`.

1. `FiveM Architect: Set Provider API Key` → choisir un provider, coller la clé (stockée dans le trousseau OS).
2. `FiveM Architect: Open Studio` → interface complète (Dashboard, AI Models, Analyzer, Assistant, Generator, Debugger, Optimizer, Security, Settings).
3. Ouvrir un projet FiveM : l'extension s'active sur `fxmanifest.lua`.

## Architecture

```
src/
 ├── core/                      # Types partagés extension ⇄ webview (aucun import Node/VS Code)
 │    ├── aiTypes.ts            # Providers, orchestration, usage
 │    ├── fivemTypes.ts         # ProjectMap, findings, génération
 │    └── messages.ts           # Protocole RPC typé du webview
 ├── extension/
 │    ├── extension.ts          # Point d'entrée / composition des services
 │    ├── commands/             # 10 commandes VS Code
 │    ├── providers/            # Studio panel, sidebar, tree Project Map, HTML/CSP
 │    ├── services/             # Logger, workspace, MessageBridge (RPC host)
 │    ├── ai/
 │    │    ├── catalog.ts       # 18 providers, 5 protocoles wire
 │    │    ├── clients.ts       # Clients HTTP fetch (OpenAI/Anthropic/Gemini/Cohere/Bedrock)
 │    │    ├── providerRegistry.ts
 │    │    ├── usageTracker.ts / costs.ts
 │    │    └── orchestrator/    # Modes, prompts experts FiveM, routeur, scoring
 │    ├── fiveM/                # manifestParser, frameworkDetector, projectScanner
 │    │    └── resourceGenerator/
 │    ├── debugger/             # errorParser (regex FXServer) + logWatcher (tail)
 │    ├── optimizer/            # Règles performance
 │    ├── security/             # Règles sécurité
 │    ├── database/             # MemoryStore (JSON, driver swappable) + VectorStore
 │    ├── mcp/                  # Serveur MCP standalone (dist/mcp-server.js)
 │    └── tools/                # ruleEngine partagé
 └── webview/                   # React 18 + Tailwind, design glassmorphism
      ├── App.tsx / main.tsx
      ├── pages/                # 9 pages
      ├── components/ui.tsx
      ├── hooks/useVscode.ts    # RPC typé postMessage
      └── styles/global.css
```

## Sécurité

- **Clés API** : exclusivement dans VS Code Secret Storage (trousseau OS) — jamais dans `settings.json` ni dans le repo.
- **Webview** : CSP stricte (nonce, aucune ressource distante), `localResourceRoots` limité à `dist/`.
- **MCP** : chemins confinés au workspace (anti path-traversal), git limité à une liste blanche de sous-commandes, écritures/terminal soumis à confirmation sauf autonomie `autonomous`.
- **Générateur** : refus d'écraser une ressource existante ; SQL généré systématiquement paramétré.

## Notes d'implémentation

- **SQLite** : la persistance mémoire utilise un driver JSON derrière une interface volontairement étroite (`MemoryStore`). Un driver sql.js (SQLite/WASM) peut être branché sans toucher aux appelants — better-sqlite3 natif est évité car son ABI doit correspondre à l'Electron de chaque version de VS Code.
- **AWS Bedrock** : routé via une gateway compatible OpenAI (le signing SigV4 n'est pas embarqué pour garder le cœur sans dépendance SDK).
- **Coûts** : la table de prix est indicative (estimation dashboard), pas une donnée de facturation.

## Scripts

| Commande | Effet |
| --- | --- |
| `npm run build` | Bundle extension + MCP + webview + CSS minifié |
| `npm run watch` | Rebuild incrémental esbuild |
| `npm run typecheck` | `tsc --noEmit` strict (extension + webview) |
| `npm run package` | typecheck + build (pré-publication) |

## Licence

MIT
