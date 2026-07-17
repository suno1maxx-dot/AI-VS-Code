import * as fs from 'fs';
import { ParsedServerError } from '../../core/fivemTypes';
import { parseServerLine } from './errorParser';

/**
 * Tails an FXServer console log file and emits structured errors as
 * they appear. Uses polling (fs.watchFile) because FXServer log files
 * are often written by another process on another drive where inotify
 * events are unreliable.
 */
export class LogWatcher {
  private offset = 0;
  private active = false;

  constructor(
    private readonly logPath: string,
    private readonly onError: (error: ParsedServerError) => void,
  ) {}

  start(): void {
    if (this.active) return;
    this.active = true;
    try {
      this.offset = fs.statSync(this.logPath).size;
    } catch {
      this.offset = 0;
    }
    fs.watchFile(this.logPath, { interval: 1000 }, (curr) => {
      if (curr.size < this.offset) this.offset = 0; // log rotated
      if (curr.size > this.offset) this.readNew(curr.size);
    });
  }

  private readNew(newSize: number): void {
    const stream = fs.createReadStream(this.logPath, {
      start: this.offset,
      end: newSize - 1,
      encoding: 'utf8',
    });
    let buffer = '';
    stream.on('data', (chunk) => (buffer += chunk));
    stream.on('end', () => {
      this.offset = newSize;
      for (const line of buffer.split('\n')) {
        const parsed = parseServerLine(line);
        if (parsed) this.onError(parsed);
      }
    });
    stream.on('error', () => {
      /* transient read failure — retry on next change */
    });
  }

  stop(): void {
    if (!this.active) return;
    this.active = false;
    fs.unwatchFile(this.logPath);
  }
}
