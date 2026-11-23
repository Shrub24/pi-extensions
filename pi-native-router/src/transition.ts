import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export interface SessionIdentity { sessionId: string }
export interface Transition extends SessionIdentity { logical: string; from: string; to: string }
export type TransitionHook = (transition: Transition, signal?: AbortSignal) => Promise<void>;
export async function beforeTransition(pi: ExtensionAPI, hook: TransitionHook, transition: Transition, timeoutMs: number, signal?: AbortSignal) {
  const work: Promise<unknown>[] = [];
  let timer: ReturnType<typeof setTimeout>;
  let abort: () => void;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Native router transition timed out after ${timeoutMs}ms`)), timeoutMs);
    abort = () => reject(new Error("Native router transition aborted"));
    signal?.addEventListener("abort", abort, { once: true });
  });
  try {
    signal?.throwIfAborted();
    pi.events.emit("native-router:before-transition", { ...transition, signal, waitUntil: (promise: Promise<unknown>) => work.push(promise) });
    await Promise.race([Promise.all([hook(transition, signal), ...work]), deadline]);
    signal?.throwIfAborted();
  } finally {
    clearTimeout(timer!);
    signal?.removeEventListener("abort", abort!);
  }
}
