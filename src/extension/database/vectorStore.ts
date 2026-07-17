import * as fs from 'fs/promises';
import * as path from 'path';

export interface VectorRecord {
  id: string;
  text: string;
  vector: number[];
  metadata: Record<string, string>;
}

/**
 * Local vector store with cosine-similarity search.
 *
 * Embeddings default to a deterministic hashed bag-of-words projection
 * (no network, no cost) which is good enough for project-memory recall.
 * When an embedding provider is available, callers can pass real
 * embeddings via `addWithVector` for higher quality search.
 */
export class VectorStore {
  private records: VectorRecord[] = [];
  private loaded = false;
  static readonly DIMENSIONS = 384;

  constructor(private readonly storageDir: string) {}

  private get filePath(): string {
    return path.join(this.storageDir, 'vectors.json');
  }

  /** Deterministic local embedding: hashed token counts, L2-normalised. */
  static embedLocal(text: string): number[] {
    const vector = new Array<number>(VectorStore.DIMENSIONS).fill(0);
    const tokens = text
      .toLowerCase()
      .split(/[^a-z0-9_]+/)
      .filter((t) => t.length > 1);
    for (const token of tokens) {
      let hash = 2166136261;
      for (let i = 0; i < token.length; i++) {
        hash ^= token.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      vector[Math.abs(hash) % VectorStore.DIMENSIONS] += 1;
    }
    const norm = Math.sqrt(vector.reduce((s, v) => s + v * v, 0)) || 1;
    return vector.map((v) => v / norm);
  }

  private static cosine(a: number[], b: number[]): number {
    let dot = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) dot += a[i] * b[i];
    return dot; // vectors are stored normalised
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    try {
      this.records = JSON.parse(await fs.readFile(this.filePath, 'utf8'));
    } catch {
      this.records = [];
    }
    this.loaded = true;
  }

  private async persist(): Promise<void> {
    await fs.mkdir(this.storageDir, { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(this.records), 'utf8');
  }

  async add(id: string, text: string, metadata: Record<string, string> = {}): Promise<void> {
    await this.addWithVector(id, text, VectorStore.embedLocal(text), metadata);
  }

  async addWithVector(
    id: string,
    text: string,
    vector: number[],
    metadata: Record<string, string> = {},
  ): Promise<void> {
    await this.load();
    this.records = this.records.filter((r) => r.id !== id);
    this.records.push({ id, text, vector, metadata });
    await this.persist();
  }

  async query(text: string, topK = 5): Promise<Array<{ record: VectorRecord; similarity: number }>> {
    await this.load();
    const queryVector = VectorStore.embedLocal(text);
    return this.records
      .map((record) => ({ record, similarity: VectorStore.cosine(queryVector, record.vector) }))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, topK);
  }

  async clear(): Promise<void> {
    this.records = [];
    await this.persist();
  }
}
