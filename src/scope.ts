import type { Project, Target } from "./schema/index.ts";

export interface VariableSymbol {
  kind: "variable";
  id: string;
  name: string;
  /** Target that owns the declaration ("Stage" for globals) */
  owner: string;
  isGlobal: boolean;
}

export interface ListSymbol {
  kind: "list";
  id: string;
  name: string;
  owner: string;
  isGlobal: boolean;
}

export interface BroadcastSymbol {
  kind: "broadcast";
  id: string;
  name: string;
}

export interface TargetScope {
  target: Target;
  index: number;
  variables: Map<string, VariableSymbol>;
  lists: Map<string, ListSymbol>;
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Deterministic symbol table for a project source.
 *
 * IDs are assigned in target/declaration order:
 *   variables: v1, v2, ...
 *   lists:     l1, l2, ...
 *   broadcasts:m1, m2, ...
 * Duplicate names are reported by the semantic validator; the maps here keep
 * the first declaration so later passes stay deterministic.
 */
export class ProjectScope {
  readonly project: Project;
  readonly targets: TargetScope[] = [];
  readonly globalVariables = new Map<string, VariableSymbol>();
  readonly globalLists = new Map<string, ListSymbol>();
  readonly broadcasts = new Map<string, BroadcastSymbol>();

  constructor(project: Project) {
    this.project = project;
    let variableSeq = 0;
    let listSeq = 0;
    let broadcastSeq = 0;

    for (let index = 0; index < project.targets.length; index++) {
      const target = project.targets[index]!;
      const scope: TargetScope = {
        target,
        index,
        variables: new Map(),
        lists: new Map(),
      };
      this.targets.push(scope);

      const isStage = target.isStage === true;
      // IDs are assigned in canonical name order so that decompile -> compile
      // reproduces identical IDs regardless of declaration order in the source.
      const sortedVars = [...(target.variables ?? [])].sort((a, b) => compareStrings(a.name, b.name));
      for (const decl of sortedVars) {
        const symbol: VariableSymbol = {
          kind: "variable",
          id: `v${++variableSeq}`,
          name: decl.name,
          owner: target.name,
          isGlobal: isStage,
        };
        if (!scope.variables.has(symbol.name)) scope.variables.set(symbol.name, symbol);
        if (isStage && !this.globalVariables.has(symbol.name)) {
          this.globalVariables.set(symbol.name, symbol);
        }
      }
      const sortedLists = [...(target.lists ?? [])].sort((a, b) => compareStrings(a.name, b.name));
      for (const decl of sortedLists) {
        const symbol: ListSymbol = {
          kind: "list",
          id: `l${++listSeq}`,
          name: decl.name,
          owner: target.name,
          isGlobal: isStage,
        };
        if (!scope.lists.has(symbol.name)) scope.lists.set(symbol.name, symbol);
        if (isStage && !this.globalLists.has(symbol.name)) {
          this.globalLists.set(symbol.name, symbol);
        }
      }
      if (isStage) {
        for (const name of [...new Set(target.broadcasts ?? [])].sort(compareStrings)) {
          if (this.broadcasts.has(name)) continue;
          this.broadcasts.set(name, { kind: "broadcast", id: `m${++broadcastSeq}`, name });
        }
      }
    }
  }

  resolveVariable(from: TargetScope, name: string): VariableSymbol | undefined {
    if (from.target.isStage === false) {
      const local = from.variables.get(name);
      if (local) return local;
    }
    return this.globalVariables.get(name);
  }

  resolveList(from: TargetScope, name: string): ListSymbol | undefined {
    if (from.target.isStage === false) {
      const local = from.lists.get(name);
      if (local) return local;
    }
    return this.globalLists.get(name);
  }

  resolveBroadcast(name: string): BroadcastSymbol | undefined {
    return this.broadcasts.get(name);
  }

  targetScopeByName(name: string): TargetScope | undefined {
    return this.targets.find((t) => t.target.name === name);
  }

  /** All block-visible dynamic menu names for a target. */
  costumeNames(scope: TargetScope): string[] {
    return (scope.target.costumes ?? []).map((c) => c.name);
  }

  soundNames(scope: TargetScope): string[] {
    return (scope.target.sounds ?? []).map((s) => s.name);
  }

  stageCostumeNames(): string[] {
    const stage = this.targets.find((t) => t.target.isStage === true);
    return stage ? stage.target.costumes.map((c) => c.name) : [];
  }
}
