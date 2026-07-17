import { useCallback, useEffect } from 'react';
import type { HostToWebviewMessage, WebviewToHostMessage } from '../../core/messages';

interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

const vscode: VsCodeApi =
  typeof acquireVsCodeApi === 'function'
    ? acquireVsCodeApi()
    : { postMessage: () => undefined, getState: () => undefined, setState: () => undefined };

let requestCounter = 0;
const pending = new Map<string, (message: HostToWebviewMessage) => void>();
const listeners = new Set<(message: HostToWebviewMessage) => void>();

window.addEventListener('message', (event: MessageEvent<HostToWebviewMessage>) => {
  const message = event.data;
  if (message && 'requestId' in message && pending.has(message.requestId)) {
    const resolve = pending.get(message.requestId)!;
    // Streaming deltas keep the request open; anything else resolves it.
    if (message.type !== 'chat/stream') pending.delete(message.requestId);
    resolve(message);
  }
  listeners.forEach((l) => l(message));
});

export function post(message: WebviewToHostMessage): void {
  vscode.postMessage(message);
}

/** RPC helper: sends a request message and resolves with its response. */
export function request<T extends HostToWebviewMessage>(
  build: (requestId: string) => WebviewToHostMessage,
): Promise<T> {
  const requestId = `req_${++requestCounter}_${Date.now()}`;
  return new Promise<T>((resolve, reject) => {
    pending.set(requestId, (message) => {
      if (message.type === 'error') reject(new Error(message.message));
      else resolve(message as T);
    });
    vscode.postMessage(build(requestId));
  });
}

/** Subscribe to unsolicited host messages (log errors, init…). */
export function useHostMessages(handler: (message: HostToWebviewMessage) => void): void {
  const stable = useCallback(handler, []);
  useEffect(() => {
    listeners.add(stable);
    return () => {
      listeners.delete(stable);
    };
  }, [stable]);
}

export function announceReady(): void {
  vscode.postMessage({ type: 'ready' } satisfies WebviewToHostMessage);
}
