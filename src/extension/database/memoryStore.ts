import * as fs from 'fs/promises';
import * as path from 'path';

export interface MemoryEntry {
  id: string;
  kind: 'architecture' | 'convention' | 'export' | 'event' | 'module' | 'preference' | 'note';
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Project memory persisted in the extension's global storage as JSON.
 *
 * The driver is deliberately behind this small class so it can be
 * swapped for a sql.js (SQLite/WASM) driver without touching callers —
 * native better-sqlite3 is avoided because its ABI must match the
 * Electron runtime of every VS Code release.
 */
export class MemoryStore {
  private entries: MemoryEntry[] = [];
  private loaded = false;

  constructor(private readonly storageDir: string) {}

  private get filePath(): string {
    return path.join(this.storageDir, 'memory.json');
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      this.entries = JSON.parse(raw);
    } catch {
      this.entries = [];
    }
    this.loaded = true;
  }

  private async persist(): Promise<void> {
    await fs.mkdir(this.storageDir, { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(this.entries, null, 2), 'utf8');
  }

  async upsert(entry: Omit<MemoryEntry, 'createdAt' | 'updatedAt'>): Promise<MemoryEntry> {
    await this.load();
    const now = new Date().toISOString();
    const existing = this.entries.find((e) => e.id === entry.id);
    if (existing) {
      existing.content = entry.content;
      existing.tags = entry.tags;
      existing.kind = entry.kind;
      existing.updatedAt = now;
      await this.persist();
      return existing;
    }
    const created: MemoryEntry = { ...entry, createdAt: now, updatedAt: now };
    this.entries.push(created);
    await this.persist();
    return created;
  }

  async byKind(kind: MemoryEntry['kind']): Promise<MemoryEntry[]> {
    await this.load();
    return this.entries.filter((e) => e.kind === kind);
  }

  async search(query: string, limit = 10): Promise<MemoryEntry[]> {
    await this.load();
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return this.entries
      .map((e) => {
        const haystack = `${e.content} ${e.tags.join(' ')}`.toLowerCase();
        const score = terms.reduce((s, t) => s + (haystack.includes(t) ? 1 : 0), 0);
        return { e, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.e);
  }

  async remove(id: string): Promise<void> {
    await this.load();
    this.entries = this.entries.filter((e) => e.id !== id);
    await this.persist();
  }

  async all(): Promise<MemoryEntry[]> {
    await this.load();
    return [...this.entries];
  }
}
