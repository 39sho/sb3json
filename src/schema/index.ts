/**
 * sb3json v0 source schema.
 *
 * This module is the single source of truth for the *shape* of an sb3json
 * project source file. It intentionally contains only structure checks that
 * can be represented in JSON Schema (no transforms, refinements, or custom
 * validators). Semantic checks (identifier resolution, opcode catalog, menu
 * values, input shapes, extensions, ...) live in a separate pass.
 */
import * as z from "zod";

/** Scalar value stored in a variable, list, or config field. */
export const ScalarValueSchema = z
  .union([z.string(), z.number(), z.boolean()])
  .meta({ description: "Scratchの変数/リストに保存できるスカラー値" });

export const VariableRefSchema = z
  .strictObject({
    var: z.string().min(1).meta({ description: "参照する変数名" }),
  })
  .meta({ id: "VariableRef", description: "変数への参照（スコープは意味検証で解決）" });

export const ListRefSchema = z
  .strictObject({
    list: z.string().min(1).meta({ description: "参照するリスト名" }),
  })
  .meta({ id: "ListRef", description: "リストへの参照（スコープは意味検証で解決）" });

export const BroadcastRefSchema = z
  .strictObject({
    broadcast: z.string().min(1).meta({ description: "参照するブロードキャスト名" }),
  })
  .meta({ id: "BroadcastRef", description: "ブロードキャストへの参照" });

/**
 * A value that can appear in a block slot.
 *
 * - string / number: literal shadow value (slot kind is decided by the catalog)
 * - VariableRef / ListRef / BroadcastRef: reporter primitives
 * - Block: nested reporter, boolean, or statement block
 * - Block[]: substack (statement list)
 *
 * Booleans are intentionally absent: Scratch has no boolean literal shadow.
 */
export const SlotValueSchema: z.ZodType<unknown> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    VariableRefSchema,
    ListRefSchema,
    BroadcastRefSchema,
    // Arrays are used for stack inputs and for procedure call arguments;
    // the semantic validator decides which element types each slot accepts.
    z.array(SlotValueSchema),
    BlockSchema,
  ]),
);

/**
 * A single Scratch block. Slot keys (inputs and fields) are stored directly
 * on the object using the Scratch input/field name (e.g. STEPS, MESSAGE,
 * SUBSTACK, VARIABLE). `op` and `next` are reserved.
 */
export const BlockSchema = z
  .object({
    op: z.string().min(1).meta({ description: "Scratchのopcode（例: motion_movesteps）" }),
    get next() {
      return z.array(BlockSchema).optional().meta({
        description: "このブロックの直後に続くスタック（Scratchのnextチェーン）",
      });
    },
    // Custom block (procedures) special keys. Only valid on procedures_* blocks.
    PROCCODE: z.string().optional().meta({
      description: "カスタムブロックのプロシージャコード（procedures_definition / procedures_call 用）",
    }),
    ARG_NAMES: z.array(z.string()).optional().meta({
      description: "カスタムブロックの引数名（procedures_definition 用、PROCCODE のプレースホルダーと同順）",
    }),
    ARGS: z.array(SlotValueSchema).optional().meta({
      description: "カスタムブロック呼び出しの引数値の配列（procedures_call 用、プレースホルダーと同順）",
    }),
    WARP: z.boolean().optional().meta({
      description: "カスタムブロックを warp（画面更新なし）で実行するか（procedures_definition 用）",
    }),
  })
  .catchall(SlotValueSchema)
  .meta({ id: "Block", description: "Scratchブロック1個に対応するオブジェクト" });

export const VariableDeclSchema = z
  .strictObject({
    name: z.string().min(1),
    value: ScalarValueSchema,
    cloud: z
      .literal(true)
      .optional()
      .meta({ description: "クラウド変数（ステージのみ・数値のみ・最大10個）" }),
  })
  .meta({ id: "VariableDecl", description: "変数宣言（ステージ=グローバル、スプライト=ローカル）" });

export const ListDeclSchema = z
  .strictObject({
    name: z.string().min(1),
    value: z.array(ScalarValueSchema),
  })
  .meta({ id: "ListDecl", description: "リスト宣言（ステージ=グローバル、スプライト=ローカル）" });

export const CostumeDeclSchema = z
  .strictObject({
    name: z.string().min(1),
    file: z
      .string()
      .min(1)
      .meta({ description: "ソースファイルからの相対パス（例: assets/cat.svg）" }),
    rotationCenterX: z.number().optional(),
    rotationCenterY: z.number().optional(),
    bitmapResolution: z.number().int().positive().optional(),
  })
  .meta({ id: "CostumeDecl", description: "コスチューム/背景の宣言" });

export const SoundDeclSchema = z
  .strictObject({
    name: z.string().min(1),
    file: z
      .string()
      .min(1)
      .meta({ description: "ソースファイルからの相対パス（例: assets/meow.wav）" }),
    rate: z.number().int().positive().optional(),
    sampleCount: z.number().int().nonnegative().optional(),
  })
  .meta({ id: "SoundDecl", description: "音の宣言" });

export const StageSchema = z
  .strictObject({
    isStage: z.literal(true),
    name: z.literal("Stage"),
    variables: z.array(VariableDeclSchema).optional(),
    lists: z.array(ListDeclSchema).optional(),
    broadcasts: z
      .array(z.string().min(1))
      .optional()
      .meta({ description: "ブロードキャスト名の宣言（Stageのみ）" }),
    costumes: z.array(CostumeDeclSchema).min(1),
    sounds: z.array(SoundDeclSchema).optional(),
    blocks: z
      .array(BlockSchema)
      .optional()
      .meta({ description: "トップレベルのスクリプト（ハットまたは独立スタック）の配列" }),
    currentCostume: z.number().int().nonnegative().optional(),
    volume: z.number().optional(),
    layerOrder: z.literal(0).optional(),
    tempo: z.number().optional(),
    videoTransparency: z.number().optional(),
    videoState: z.enum(["on", "off", "on-flipped"]).optional(),
    textToSpeechLanguage: z.string().nullable().optional(),
  })
  .meta({ id: "Stage", description: "ステージ（isStage: true）" });

export const SpriteSchema = z
  .strictObject({
    isStage: z.literal(false),
    name: z.string().min(1),
    variables: z.array(VariableDeclSchema).optional(),
    lists: z.array(ListDeclSchema).optional(),
    costumes: z.array(CostumeDeclSchema).min(1),
    sounds: z.array(SoundDeclSchema).optional(),
    blocks: z
      .array(BlockSchema)
      .optional()
      .meta({ description: "トップレベルのスクリプト（ハットまたは独立スタック）の配列" }),
    currentCostume: z.number().int().nonnegative().optional(),
    volume: z.number().optional(),
    layerOrder: z.number().int().min(1).optional(),
    x: z.number().optional(),
    y: z.number().optional(),
    size: z.number().optional(),
    direction: z.number().optional(),
    draggable: z.boolean().optional(),
    visible: z.boolean().optional(),
    rotationStyle: z.enum(["all around", "left-right", "don't rotate"]).optional(),
  })
  .meta({ id: "Sprite", description: "スプライト（isStage: false）" });

export const TargetSchema = z
  .discriminatedUnion("isStage", [StageSchema, SpriteSchema])
  .meta({ id: "Target", description: "ステージまたはスプライト" });

export const ProjectSchema = z
  .strictObject({
    sb3json: z.literal(1).meta({ description: "sb3jsonフォーマットのバージョン" }),
    extensions: z
      .array(z.string().min(1))
      .optional()
      .meta({ description: "使用する拡張機能ID（例: pen）" }),
    targets: z.array(TargetSchema).min(1),
  })
  .meta({
    id: "Project",
    title: "sb3json project",
    description: "sb3json v0 プロジェクトソース（1ファイル=1プロジェクト）",
  });

export type ScalarValue = z.infer<typeof ScalarValueSchema>;
export type VariableRef = z.infer<typeof VariableRefSchema>;
export type ListRef = z.infer<typeof ListRefSchema>;
export type BroadcastRef = z.infer<typeof BroadcastRefSchema>;
export type Block = z.infer<typeof BlockSchema>;
export type VariableDecl = z.infer<typeof VariableDeclSchema>;
export type ListDecl = z.infer<typeof ListDeclSchema>;
export type CostumeDecl = z.infer<typeof CostumeDeclSchema>;
export type SoundDecl = z.infer<typeof SoundDeclSchema>;
export type Stage = z.infer<typeof StageSchema>;
export type Sprite = z.infer<typeof SpriteSchema>;
export type Target = z.infer<typeof TargetSchema>;
export type Project = z.infer<typeof ProjectSchema>;

/** Generate the JSON Schema (draft 2020-12) for the source format. */
export function projectJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(ProjectSchema, { io: "input" }) as Record<string, unknown>;
}
