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
  /** One manual step (one 60fps tick); currentStepTime is initialized to 60fps by default. */
  step(count?: number): void;
  /** Press/release a Scratch key ("space", "up arrow", "a", ...). */
  keyDown(key: string): void;
  keyUp(key: string): void;
  /** Press/release the mouse at Scratch coordinates (480x360 stage). */
  mouseDown(x: number, y: number): void;
  mouseUp(x: number, y: number): void;
}

interface IoDevicesLike {
  keyboard?: { postData(data: { key: string; isDown: boolean }): void };
  mouse?: {
    postData(data: {
      x: number;
      y: number;
      canvasWidth: number;
      canvasHeight: number;
      isDown: boolean;
    }): void;
  };
}

function toDomKey(key: string): string {
  switch (key) {
    case "space":
      return " ";
    case "up arrow":
      return "ArrowUp";
    case "down arrow":
      return "ArrowDown";
    case "left arrow":
      return "ArrowLeft";
    case "right arrow":
      return "ArrowRight";
    case "enter":
      return "Enter";
    default:
      return key;
  }
}

/**
 * Load an .sb3 into scratch-vm headlessly (no renderer/storage required for SVG projects).
 *
 * Without a renderer, scratch-vm's sequencer would keep ticking threads until its
 * 12ms budget expires, since `requestRedraw` is only called by rendered targets.
 * We emulate one redraw request per tick so each `step()` advances exactly one
 * frame, matching the Scratch player's 30fps/60fps thread scheduling.
 */
export async function loadHeadless(sb3: Uint8Array): Promise<HeadlessSession> {
  const vm = new VM();
  await vm.loadProject(sb3);
  const runtime = vm.runtime;
  runtime.currentStepTime = 1000 / 60;
  const internal = runtime as unknown as {
    redrawRequested?: boolean;
    sequencer?: { stepThread?: (thread: unknown) => unknown };
  };
  const sequencer = internal.sequencer;
  if (sequencer && typeof sequencer.stepThread === "function") {
    const originalStepThread = sequencer.stepThread.bind(sequencer);
    sequencer.stepThread = (thread: unknown) => {
      const result = originalStepThread(thread);
      internal.redrawRequested = true;
      return result;
    };
  }
  const sayEvents: SayEvent[] = [];
  runtime.on("SAY", (target: VmTarget, type: string, text: string) => {
    sayEvents.push({ target: target.getName(), type, text });
  });
  const io = (runtime as unknown as { ioDevices?: IoDevicesLike }).ioDevices;
  const postMouse = (x: number, y: number, isDown: boolean) => {
    if (!io?.mouse) throw new Error("scratch-vm mouse device is unavailable");
    const clientX = Math.max(1, Math.min(479, Math.round(x + 240)));
    const clientY = Math.max(1, Math.min(359, Math.round(180 - y)));
    io.mouse.postData({
      x: clientX,
      y: clientY,
      canvasWidth: 480,
      canvasHeight: 360,
      isDown,
    });
  };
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
    keyDown(key: string) {
      if (!io?.keyboard) throw new Error("scratch-vm keyboard device is unavailable");
      io.keyboard.postData({ key: toDomKey(key), isDown: true });
    },
    keyUp(key: string) {
      if (!io?.keyboard) throw new Error("scratch-vm keyboard device is unavailable");
      io.keyboard.postData({ key: toDomKey(key), isDown: false });
    },
    mouseDown(x: number, y: number) {
      postMouse(x, y, true);
    },
    mouseUp(x: number, y: number) {
      postMouse(x, y, false);
    },
  };
}

/** Flush pending promise callbacks (e.g. setTimeout-based blocks resolving). */
export async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}
