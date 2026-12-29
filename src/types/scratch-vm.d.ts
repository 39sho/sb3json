declare module "scratch-vm" {
  export interface VmTarget {
    id: string;
    getName(): string;
    isStage: boolean;
    x: number;
    y: number;
    direction: number;
    size: number;
    visible: boolean;
    currentCostume: number;
    variables: Record<string, { id: string; name: string; value: unknown; type: string }>;
    getCustomState(key: string): unknown;
    setCustomState(key: string, value: unknown): void;
  }

  export interface VmRuntime {
    targets: VmTarget[];
    threads: unknown[];
    currentStepTime: number | null;
    _step(): void;
    on(event: string, listener: (...args: any[]) => void): void;
    off(event: string, listener: (...args: any[]) => void): void;
  }

  export default class VirtualMachine {
    runtime: VmRuntime;
    constructor();
    loadProject(input: Uint8Array | ArrayBuffer | string | object): Promise<void>;
    greenFlag(): void;
    start(): void;
    quit(): void;
    stopAll(): void;
  }
}
