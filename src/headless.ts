import VM, { type VmRuntime, type VmTarget } from "scratch-vm";

export interface SayEvent {
  target: string;
  type: string;
  text: string;
}

/**
 * Deterministic fake timer environment for scratch-vm tests.
 * `looks_sayforsecs`, `control_wait`, `glide` etc. use global setTimeout.
 */
export interface FakeClock {
  now: number;
  readonly pendingCount: number;
  advance(ms: number): void;
  /** Restore the real timer functions. */
  restore(): void;
}

export function installFakeClock(): FakeClock {
  const realSetTimeout = globalThis.setTimeout;
  const realClearTimeout = globalThis.clearTimeout;
  let now = 0;
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: (...args: any[]) => void; args: any[] }>();

  globalThis.setTimeout = ((fn: (...args: any[]) => void, ms?: number, ...args: any[]) => {
    const id = nextId++;
    timers.set(id, { at: now + Number(ms ?? 0), fn, args });
    return id as unknown as NodeJS.Timeout;
  }) as typeof setTimeout;

  globalThis.clearTimeout = ((id: NodeJS.Timeout | number) => {
    timers.delete(Number(id));
  }) as typeof clearTimeout;

  return {
    get now() {
      return now;
    },
    get pendingCount() {
      return timers.size;
    },
    advance(ms: number) {
      const target = now + ms;
      for (;;) {
        let nextIdFound: number | undefined;
        let nextEntry: { at: number; fn: (...args: any[]) => void; args: any[] } | undefined;
        for (const [id, t] of timers) {
          if (t.at <= target && (!nextEntry || t.at < nextEntry.at)) {
            nextEntry = t;
            nextIdFound = id;
          }
        }
        if (!nextEntry || nextIdFound === undefined) break;
        timers.delete(nextIdFound);
        now = nextEntry.at;
        nextEntry.fn(...nextEntry.args);
      }
      now = target;
    },
    restore() {
      globalThis.setTimeout = realSetTimeout;
      globalThis.clearTimeout = realClearTimeout;
    },
  };
}

export interface HeadlessSession {
  vm: VM;
  runtime: VmRuntime;
  target(name: string): VmTarget;
  sayEvents: SayEvent[];
  /** One manual step; currentStepTime is initialized to 60fps by default. */
  step(count?: number): void;
}

/** Load an .sb3 into scratch-vm headlessly (no renderer/storage required for SVG projects). */
export async function loadHeadless(sb3: Uint8Array): Promise<HeadlessSession> {
  const vm = new VM();
  await vm.loadProject(sb3);
  const runtime = vm.runtime;
  runtime.currentStepTime = 1000 / 60;
  const sayEvents: SayEvent[] = [];
  runtime.on("SAY", (target: VmTarget, type: string, text: string) => {
    sayEvents.push({ target: target.getName(), type, text });
  });
  return {
    vm,
    runtime,
    target(name: string) {
      const found = runtime.targets.find((t) => t.getName() === name);
      if (!found) throw new Error(`スプライトが見つかりません: ${name}`);
      return found;
    },
    sayEvents,
    step(count = 1) {
      for (let i = 0; i < count; i++) runtime._step();
    },
  };
}

/** Flush pending promise callbacks (e.g. setTimeout-based blocks resolving). */
export async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}
