# sb3json 仕様（v0）

Scratch 3 プロジェクト（`.sb3`）のための、コンパクトなブロック指向 JSON DSL「sb3json」と、
その検証器・コンパイラ・逆コンパイラ・ヘッドレス検証ハーネスの仕様。

- ステータス: v0 実装済み（ドラフト仕様）
- 対象: Scratch 3 (`project.json` semver 3.x)
- スキーマの唯一の定義元: `src/schema/index.ts`（Zod 4）
  - 生成物: `schema/sb3json.schema.json`（`npm run schema` で再生成）

## 1. 目的と v0 ゴール

### v0 ゴール

1. 旗クリックで猫が動いて「こんにちは」と言う `.sb3` を sb3json から生成する。
2. 生成した `.sb3` が `scratch-parser` 6.0.1 を通過する。
3. 生成した `.sb3` を `scratch-vm` 5.0.300 でヘッドレス実行し、スプライトの移動と発話を確認する。
4. `.sb3` → sb3json の逆コンパイルと往復（再コンパイル）が一致する。

v0 の 4 項目はすべて実装済みで、`npm test` により自動検証される
（`examples/cat.sb3.json` がサンプル）。

### 設計方針（確定済み）

- **ソースは JSON**。生の `project.json` ではなく、ブロック指向の DSL にする。
- **ブロックと 1:1 対応**。最適化・抽象化・糖衣構文による意味の変化はしない。
  ブロック ID、`parent`/`next`、shadow、mutation、変数/リスト/ブロードキャスト ID、
  アセットの md5 などはコンパイラが生成する。
- **Zod 4 をスキーマの唯一の定義元**にする。`z.infer` で TS 型、`z.toJSONSchema()` で JSON Schema を出力。
  Zod には構造・形状チェックだけを置き、`transform` / `refine` / `custom` など
  JSON Schema に落ちない機能は使わない。
- 意味検証（未定義参照、重複宣言、opcode、入力形状、メニュー値、引数、拡張機能など）は
  Zod の外側の別パスで行う。
- エラー位置は JSON Pointer を元のソースの行:列に変換して表示する。
- CLI のビルドは生成物を `scratch-parser` で検証してから出力する。
  ヘッドレス VM 検証はテストハーネス（`src/headless.ts`）とテストスイートで行う。
- 技術スタック: TypeScript / Node 26（ネイティブ TS 実行）/ npm。

### v0 で対応する範囲（ユーザー確認済み）

- **ファイル構成**: 1 ファイル = 1 プロジェクト（`.sb3.json`）。`targets` 配列に Stage と Sprite を含める。
- **ブロック記法**: `op` は Scratch の opcode そのまま、入力/フィールド名も `project.json` と同じ名前を
  ブロックオブジェクトの直下のキーに置く（例: `{"op":"motion_movesteps","STEPS":10}`）。
- **カスタムブロック（mutations）**: v0 では対象外（v0.1 以降）。`procedures_*` は未対応。
- **拡張機能**: 対応する。トップレベル `extensions` で宣言し、拡張ブロックの opcode を使用できる。
  v0 では `pen` を最初の対応拡張としてカタログに持つ（他拡張はカタログ追加で拡張）。
- **アセット**: ソースファイルからの相対パス参照。コンパイラが読み込んで md5 を計算し zip に格納する。
  リポジトリに自作の簡易猫 SVG を同梱し、単体で v0 ゴールを再現できるようにする。
- **モニター・コメント・クラウド変数**: v0 では未対応。逆コンパイル時は黙って捨てずエラーにする。

## 2. パイプライン

```
.sb3.json (テキスト)
   │ jsonc-parser でパース（コメント・末尾カンマ禁止、構文エラーは行:列付き）
   ▼
Zod 構造検証（ProjectSchema）            ← 行:列付き Diagnostic に変換
   │
   ▼
意味検証（カタログ + シンボル解決）        ← 行:列付き Diagnostic に変換
   │
   ▼
コンパイル
   ├─ シンボル ID / ブロック ID を決定的に生成
   ├─ アセットを読み込み md5 計算
   ├─ project.json を生成
   └─ .sb3 (zip) を生成
   │
   ▼
検証
   ├─ scratch-parser で .sb3 を検証（CLI build でも実施）
   └─ scratch-vm でヘッドレス実行（テストハーネス src/headless.ts）
```

逆方向:

```
.sb3 (zip: project.json + assets)
   │ fflate で展開
   ▼
project.json → sb3json 正準形（targets / シンボル宣言 / ブロック木）へ変換
   └─ アセットは assets/<md5ext> として取り出し、ソースから相対参照
```

## 3. ソース形式（sb3json v1 ドラフト）

### 3.1 トップレベル

```json
{
  "sb3json": 1,
  "extensions": ["pen"],
  "targets": [/* Stage が必ず先頭、続いて Sprite */]
}
```

| フィールド | 必須 | 説明 |
|---|---|---|
| `sb3json` | ✓ | フォーマットバージョン。現在 `1` 固定 |
| `extensions` | | 使用する拡張機能 ID の配列（例: `"pen"`）。重複不可、カタログに存在する ID のみ |
| `targets` | ✓ | ターゲット配列。**先頭が Stage**（`isStage: true`）、Stage はちょうど 1 つ |

`project.json` の `meta` はソースに書かず、コンパイラが固定値
（`semver: "3.0.0"`, `vm: "5.0.300"`, `agent: "sb3json"`）を生成する。

### 3.2 ターゲット

Stage と Sprite は `isStage` で判別する。

共通フィールド:

| フィールド | 必須 | 既定値（コンパイル時） | 説明 |
|---|---|---|---|
| `isStage` | ✓ | — | `true` = Stage, `false` = Sprite |
| `name` | ✓ | — | Stage は `"Stage"` 固定。Sprite は一意な名前（`"_stage_"` 禁止） |
| `variables` | | `[]` | 変数宣言 `{ "name": string, "value": string\|number\|boolean }` |
| `lists` | | `[]` | リスト宣言 `{ "name": string, "value": Scalar[] }` |
| `costumes` | ✓ | — | 1 個以上のコスチューム/背景宣言 |
| `sounds` | | `[]` | 音宣言 |
| `blocks` | | `[]` | トップレベルブロック（スクリプト）の配列 |
| `currentCostume` | | `0` | 表示中のコスチューム番号 |
| `volume` | | `100` | 音量 |
| `layerOrder` | | Stage=0, Sprite=配列順(1..) | レイヤー順 |

Stage 固有:

| フィールド | 既定値 | 説明 |
|---|---|---|
| `broadcasts` | `[]` | ブロードキャスト名の宣言（Stage のみ） |
| `tempo` | `60` | BPM |
| `videoTransparency` | `50` | ビデオ透過度 |
| `videoState` | `"on"` | `"on"` / `"off"` / `"on-flipped"` |
| `textToSpeechLanguage` | `null` | 文字列または `null` |

Sprite 固有:

| フィールド | 既定値 | 説明 |
|---|---|---|
| `x` / `y` | `0` / `0` | 位置 |
| `size` | `100` | 大きさ (%) |
| `direction` | `90` | 向き |
| `draggable` | `false` | ドラッグ可能 |
| `visible` | `true` | 表示 |
| `rotationStyle` | `"all around"` | `"all around"` / `"left-right"` / `"don't rotate"` |

### 3.3 コスチューム・音

```json
{ "name": "cat", "file": "assets/cat.svg" }
{ "name": "cat", "file": "assets/cat.svg", "rotationCenterX": 60, "rotationCenterY": 60 }
{ "name": "meow", "file": "assets/meow.wav" }
```

- `file` はソースファイルのディレクトリからの相対パス。絶対パスや `..` で外へ出るパスは拒否する。
- 対応拡張子: コスチューム `svg` / `png` / `jpg` / `jpeg` / `bmp` / `gif`、音 `wav` / `mp3`。
- コンパイラがファイルを読み、`md5` を `assetId`、`<md5>.<拡張子>` を `md5ext`、拡張子から `dataFormat` を生成。
  同じ内容のファイルは zip 内で 1 エントリに集約される。
- コスチュームの `rotationCenterX/Y` の既定値は `0`、`bitmapResolution` の既定値は `1`。
- 音の `rate` / `sampleCount` は省略可能。省略時は WAV なら RIFF ヘッダから取得し、それ以外は
  `rate: 44100`, `sampleCount: 0`。音の `format` は `""` を出力する。
- アセットの読み込み失敗・未対応拡張子は診断 `E_ASSET_READ` / `E_ASSET_FORMAT` になる。

### 3.4 ブロック

1 つのオブジェクトが Scratch の 1 ブロックに対応する。

```json
{
  "op": "looks_sayforsecs",
  "MESSAGE": "こんにちは",
  "SECS": 2,
  "next": [
    { "op": "motion_movesteps", "STEPS": 10 }
  ]
}
```

- 予約キー:
  - `op`（必須）: Scratch の opcode（例: `event_whenflagclicked`, `motion_movesteps`）。
  - `next`（任意）: 直後に続くブロックの配列（Scratch の `next` チェーン）。
    `next` を書けるのは `blocks` 配列のトップレベルブロック（スクリプト先頭）だけ。
    スタックの途中や `SUBSTACK` の中では `next` を書かず、配列の並びで順序を表す（`E_NESTED_NEXT`）。
- それ以外のキーは Scratch の**入力名またはフィールド名**（`STEPS`, `MESSAGE`, `SUBSTACK`, `CONDITION`, `VARIABLE` など）。
  入力かフィールドか、shadow の種類、メニュー値の妥当性はカタログと意味検証で判定する。
- `blocks` 配列の各要素がトップレベルのスクリプト。通常はハットブロックから始まる。
- `SUBSTACK` / `SUBSTACK2` などのスタック入力はブロック配列で書く（空配列または省略は空スタック）。

C ブロックと変数の例:

```json
{
  "op": "event_whenflagclicked",
  "next": [
    {
      "op": "control_forever",
      "SUBSTACK": [
        {
          "op": "control_if",
          "CONDITION": {
            "op": "sensing_keypressed",
            "KEY_OPTION": "space"
          },
          "SUBSTACK": [
            { "op": "data_changevariableby", "VARIABLE": { "var": "score" }, "VALUE": 1 }
          ]
        },
        { "op": "motion_movesteps", "STEPS": { "var": "speed" } }
      ]
    }
  ]
}
```

スロット値として書けるもの:

| 形 | 意味 | 例 |
|---|---|---|
| `number` | 数値リテラル。カタログの入力型に応じた数値 shadow になる | `"STEPS": 10` |
| `string` | 文字列リテラル、またはメニュー/フィールドの値。`text` 入力は数値リテラルも受け付け文字列化する | `"MESSAGE": "こんにちは"` |
| `{ "var": "name" }` | 変数参照（`data_variable` レポーター） | `"VALUE": { "var": "score" }` |
| `{ "list": "name" }` | リスト参照（`data_listcontents` レポーター） | `"VALUE": { "list": "items" }` |
| `{ "broadcast": "name" }` | ブロードキャスト参照（ID を解決） | `"BROADCAST_INPUT": { "broadcast": "go" }` |
| `{ "op": "...", ... }` | ネストした reporter / boolean / stack ブロック | `"NUM1": { "op": "operator_add", "NUM1": 1, "NUM2": 2 }` |
| `Block[]` | スタック入力（`SUBSTACK` / `SUBSTACK2`） | `"SUBSTACK": [ ... ]` |

補足:

- `true` / `false` はスロット値に書けない（Scratch に真偽値リテラル shadow が存在しないため）。
  真偽値は `operator_equals` などの boolean レポーターで表す。
- 空のスタック入力（`SUBSTACK` を省略、または `[]`）は同じ意味に正規化され、`inputs` から省略される。
- 変数・リスト・ブロードキャストは**名前**で宣言・参照する。ID はコンパイラが決定的に生成する。
  - 変数/リストはカレントターゲットのローカル宣言を先に探し、なければ Stage のグローバル宣言を探す。
  - v0 ではローカル名とグローバル名の衝突を禁止する（曖昧さをなくすため）。
- リテラル値の shadow 生成（どの primitive コードを使うか）はカタログが決める。
  例: `STEPS` は `math_number`（primitive 4）、`MESSAGE` は `text`（primitive 10）。
- メニュー入力は DSL では文字列で書き、コンパイラがメニュー shadow ブロックを生成する
  （例: `looks_switchcostumeto` の `COSTUME: "cat"` → shadow ブロック `looks_costume`）。
  メニューはカタログの定義（固定値または動的: コスチューム名・背景名・音名・他スプライト名など）で検証する。
- メニューがフィールドのブロック（例: `event_whenkeypressed` の `KEY_OPTION`）はフィールドとして直接出力する。
- `data_variable` / `data_listcontents` を明示ブロックとして書いてもよいが、コンパイル時は
  primitive へ正規化し、逆コンパイルは `{ "var": ... }` / `{ "list": ... }` を出力する。
- `control_stop` の mutation（`hasnext`）は `STOP_OPTION` からコンパイラが生成する
  （`"other scripts in sprite"` は stack、それ以外は cap）。

### 3.5 正準形（逆コンパイル出力）

逆コンパイルは以下の正準形を出力する。コンパイル→逆コンパイル→再コンパイルで同じ
`project.json` になること（正準形の冪等性）をテストする。

- トップレベルのキー順: `sb3json`, `extensions`（空なら省略、ソート済み）, `targets`。
- `targets` は Stage を先頭に、`project.json` の順序を保つ。
- ターゲット内の宣言順: `variables` / `lists` / `broadcasts` は名前の昇順。空の宣言配列は省略する。
- 既定値と同じターゲットプロパティは省略する（例: `volume: 100`, `layerOrder` が既定値, `x/y: 0`）。
- `costumes` の `rotationCenterX/Y` は `0`、`bitmapResolution` は `1` のとき省略する。
- `blocks` はトップレベルブロックを配置座標（y, x, id）順に並べる。
- `next` は空なら省略、`SUBSTACK` 等の空スタックは省略。
- 占有された shadow（reporter が差し込まれた入力の下の shadow）は DSL に表現しない。
- 参照レポーターは `{ "var": "名前" }` / `{ "list": "名前" }` / `{ "broadcast": "名前" }` の正準形で出力する
  （`data_variable` 等の明示ブロックで書かれていても正準形へ正規化する）。
- アセット参照は `assets/<md5ext>` に統一。

## 4. ブロックカタログと意味検証

### 4.1 カタログ

`src/catalog/` に opcode ごとの定義を持つ（データ駆動）。主な情報:

- `opcode`, `shape`: `hat` / `stack` / `cap` / `reporter` / `boolean`
- `extension?`: 拡張機能 ID（`pen` など）。コアブロックはなし
- `inputs`: 名前、必須/任意、型（`number`, `positive_number`, `whole_number`, `integer`, `angle`, `string`, `color`, `boolean`, `stack`, `menu`, `broadcast`）、メニュー ID/値、menu shadow ブロックの opcode とフィールド、既定 shadow 値
- `fields`: 名前、必須/任意、型（`menu`, `variable`, `list`, `broadcast`, `string`, `number`）、メニュー ID
- メニュー定義: 固定値リスト、または動的（コスチューム名、背景名、音名、スプライト名、変数名など）
- `shapeByField` / `mutationRule`: `control_stop` の形状と mutation 生成

実データは `src/catalog/generated.ts`（標準コア 153 ブロック + `pen` 拡張 14 ブロック、30 メニュー）。
legacy ブロックも含む。scratch-blocks / scratch-gui / scratch-vm 5.0.300 の定義から抽出・検証した。
`pen_menu_colorParam` のフィールド名が `colorParam` である点や、`sensing_current` に
`sensing_currentmenu` が存在しない点などの落とし穴を反映している。

### 4.2 意味検証でエラーにするもの

- `targets`: Stage が先頭にちょうど 1 つ。Sprite 名の重複、`"_stage_"`、`name` の重複。
- 宣言: 同一スコープ内の変数名・リスト名の重複、Stage のグローバル名と Sprite のローカル名の衝突、
  ブロードキャスト名の重複。Stage 以外の `broadcasts`（スキーマで拒否）。
- `currentCostume` がコスチューム数を超える。
- `extensions`: 未知の拡張 ID、重複。拡張ブロックを使うのに宣言がない（逆に未使用宣言は許可）。
- ブロック:
  - opcode がカタログにない（カスタムブロック含む）。
  - ブロック形状と配置の不一致（reporter/boolean がトップレベル、`next` に reporter、cap に `next`、など）。
  - 未知のスロット、必須スロットの欠落、入力とフィールドの種別取り違え。
  - 入力形状の不一致（stack 入力にブロック単体、boolean 入力にリテラル、数値入力に文字列、など）。
  - メニュー値が定義にない/動的メニューの参照先が存在しない。
  - `{var}` / `{list}` / `{broadcast}` の未定義参照。
  - `extensions` にない拡張のブロック。
  - トップレベル以外のブロックに `next` を書いている（`E_NESTED_NEXT`）。
  - スタック配列の途中に cap ブロック（`control_forever` や `control_stop` の all/this script など）がある（`E_CAP_NOT_LAST`）。
  - ハットブロックがスタックの途中にある（`E_NESTED_HAT`）。
- アセット（コンパイル時）: ファイルが存在しない、拡張子・形式が未対応、名前重複。
- 診断コードは概ね `E_JSON_SYNTAX`, `E_SCHEMA`, `E_UNKNOWN_OPCODE`, `E_UNKNOWN_SLOT`,
  `E_MISSING_SLOT`, `E_INPUT_SHAPE`, `E_INPUT_VALUE`, `E_FIELD_SHAPE`, `E_FIELD_VALUE`,
  `E_UNDEFINED_VARIABLE`, `E_UNDEFINED_LIST`, `E_UNDEFINED_BROADCAST`, `E_MENU_VALUE`,
  `E_UNKNOWN_EXTENSION`, `E_DUPLICATE_EXTENSION`, `E_EXTENSION_NOT_DECLARED`,
  `E_TOP_LEVEL_SHAPE`, `E_NOT_STATEMENT`, `E_NEXT_NOT_ALLOWED`, `E_NESTED_NEXT`,
  `E_NESTED_HAT`, `E_CAP_NOT_LAST`, `E_DUPLICATE_*`, `E_SHADOWED_*`, `E_COSTUME_INDEX`,
  `E_RESERVED_NAME`, `E_STAGE_FIRST`, `E_STAGE_COUNT`, `E_ASSET_READ`, `E_ASSET_FORMAT`。

### 4.3 Zod が担当する範囲

- JSON の型・必須キー・列挙値（`rotationStyle`, `videoState` など）・配列要素の形。
- 予約キー `op`/`next` の形、スロット値の大まかな形（上記 3.4 の表）。
- 参照オブジェクト `{var}`, `{list}`, `{broadcast}` の形。
- これらはすべて `z.toJSONSchema()` で JSON Schema に表現できる構文のみで書く。

## 5. コンパイル仕様

### 5.1 ID とレイアウト

- 変数 ID: `v1`, `v2`, ...（ターゲット順、ターゲット内は変数名の昇順）
- リスト ID: `l1`, `l2`, ...（同様にリスト名の昇順）
- ブロードキャスト ID: `m1`, `m2`, ...（Stage のブロードキャスト名の昇順）
- ブロック ID: ターゲットごとに `b1`, `b2`, ...（ソースのブロック木を深さ優先で走査した順。
  生成されるメニュー shadow ブロックも同じ採番に含める）
- 宣言を名前順に正準化してから ID を振るため、逆コンパイル正準形→再コンパイルで同じ ID に戻る。
- すべての ID はソースが同じなら毎回同じ値になる（決定的）。逆コンパイルは ID に依存しない。
- トップレベルブロックの配置: 4 列グリッド（`x = 40 + col * 450`, `y = 40 + row * 450`）。

### 5.2 project.json への変換

- ブロック: `opcode`（`op` から）、`next`（なければ `null`）、`parent`（トップレベルは `null`）、
  `inputs`、`fields`、`shadow: false`、`topLevel` と（トップレベルのみ）`x`/`y`。
  メニュー shadow ブロックは `shadow: true`, `topLevel: false`, `parent` 付き、`next: null`, `inputs: {}`。
- 入力のシリアライズ:
  - リテラル: `[1, [primitiveCode, value]]`（数値は文字列化）
  - メニュー入力（リテラル）: `[1, shadowBlockId]`（shadow メニューブロックを生成）
  - ネストした reporter: shadow ありなら `[3, blockId, shadow]`、boolean 等 shadow なしなら `[2, blockId]`
  - 変数/リスト/ブロードキャストの参照レポーター: 圧縮 primitive
    `[3, [12, name, id], shadow]` など（`data_variable`/`data_listcontents` は primitive 12/13、
    ブロードキャストは 11）
  - メニュー入力（reporter で占有）: `[3, reporter, shadowBlockId]`
  - スタック入力: 空なら `inputs` から省略、非空なら `[2, firstBlockId]`
- フィールド: 単純値は `[value]`（逆コンパイルは `[value, null]` 形式も受け付ける）、
  変数/リスト/ブロードキャストは `[name, id]`。
- `data_variable` / `data_listcontents` の明示ブロックは primitive `[12/13, name, id]` に圧縮する。
- 数値・色などの shadow primitive コードはカタログ定義に従う
  （4: math_number, 5: positive_number, 6: whole_number, 7: integer, 8: angle, 9: colour, 10: text）。
  占有された shadow の既定値はカタログの Scratch 既定値を使う。
- `control_stop` は `mutation: { tagName: "mutation", children: [], hasnext: "true"|"false" }` を生成。
- `meta` は固定値 `{ semver: "3.0.0", vm: "5.0.300", agent: "sb3json" }`、`extensions` はソート済み配列。
- アセットは `<md5ext>` 名で zip に格納。`project.json` は UTF-8。
- zip は再現可能（エントリ名ソート、エントリの mtime を固定）。

## 6. 逆コンパイル

- `project.json` の `blocks` からトップレベルブロックを起点に `next` チェーンと `SUBSTACK` をたどり、
  DSL のブロック木へ戻す。
- 圧縮 primitive・メニュー shadow ブロック・占有 shadow を解決し、DSL のリテラル/参照/メニュー値へ戻す。
- 変数/リスト/ブロードキャストの ID を宣言名へ解決する。
- スキーマに存在するが DSL で表現できない情報（モニター、コメント、クラウド変数、カスタムブロック、
  カタログ外 opcode、未知の拡張、トップレベルの変数/リストレポーター）は黙って捨てず
  `DecompileError` を投げる。
- フィールドは `[value]` と `[value, null]` の両方を受け付ける。
- 正準形は 3.5 の通り。正準形→コンパイル→逆コンパイルは同じソースになり、
  コンパイル→逆コンパイル→コンパイルは同じ `project.json` と同一バイト列の `.sb3` になる。

## 7. エラー位置

- 診断は `{ code, message, path, severity }` を持つ。`path` は JSON Pointer のトークン配列。
- テキストからパースした場合は `jsonc-parser` の構文木から該当ノードのオフセットを求め、
  行:列（1 始まり）に変換して `path` とともに表示する。
- Zod の issue は `path` をそのまま JSON Pointer に変換する。
- 存在しないキー（必須スロット欠落など）は親オブジェクトの位置を指す。

## 8. API / CLI

- ライブラリ API（`src/index.ts` から再エクスポート）:
  - `parseProjectSource(text, catalog)` → `{ project?, diagnostics, tree? }`
  - `validateProject(project, catalog)` → `Diagnostic[]`
  - `compileProject(project, catalog, { baseDir })` → `{ sb3?, projectJson?, assets, diagnostics }`
  - `decompileSb3(sb3, catalog)` → `{ source, assets, projectJson }`
  - `validateWithScratchParser(sb3)`（Promise）
  - `loadHeadless(sb3)` / `installFakeClock()`（ヘッドレス VM テスト用）
- CLI（`npm run sb3json -- <cmd>` / `node src/cli.ts`）:
  - `sb3json validate <file.sb3.json>`
  - `sb3json build <file.sb3.json> [-o out.sb3]`（既定出力: `.sb3.json` を `.sb3` に置換）
  - `sb3json decompile <input.sb3> [-o out.sb3.json]`（`out.sb3.json` と同じディレクトリの `assets/` に展開）
  - `sb3json schema`
- `build` は生成後に `scratch-parser` 検証を通し、失敗すれば出力しない。
  出力先の親ディレクトリは自動作成する。

## 9. テスト戦略と実装状況

`npm test` で 27 テスト（7 ファイル）を実行する。

- `test/schema.test.ts`: 正常/異常ソースの Zod パース、JSON Schema 生成の一致、JSON/Zod エラーの行:列。
- `test/validate.test.ts`: 未定義参照、重複、メニュー値、形状不一致、拡張未宣言、cap 配置、next 規則など。
- `test/catalog.test.ts`: カタログのメニュー/shadow 参照整合性、`pen_menu_colorParam` など重要仕様。
- `test/compile.test.ts`: 生成 `project.json` 構造、決定性、`scratch-parser` 通過、
  ヘッドレス VM（旗→移動→「こんにちは」→2 秒後に消える）、逆コンパイル往復のバイト一致。
- `test/blocks.test.ts`: 変数/リスト/ブロードキャスト、メニュー shadow、reporter、C ブロック、
  `control_stop` mutation、ペン拡張を含むリッチな往復、VM 実行、逆コンパイルエラー。
- `test/headless.test.ts`: `scratch-parser` ラッパーと疑似タイマーによる決定的な VM 実行。
- `test/cli.test.ts`: validate/build/decompile の一連の CLI 動作、失敗時に出力しないこと。
- 実装ファイル: `src/schema/`, `src/catalog/`, `src/scope.ts`, `src/validate.ts`, `src/compile.ts`,
  `src/decompile.ts`, `src/assets.ts`, `src/sb3.ts`, `src/headless.ts`, `src/cli.ts`,
  `examples/cat.sb3.json`, `examples/assets/*.svg`。

## 10. 未決事項・v0 対象外

- カスタムブロック（`procedures_definition` / `procedures_call` / 引数 / mutations / warp）
- モニター（変数・リストの表示、スライダー、座標）— 逆コンパイル時はエラー
- コメント — 逆コンパイル時はエラー
- クラウド変数 — 逆コンパイル時はエラー
- トップレベルの変数/リストレポーター（ブロックとして置かれたもの）— 逆コンパイル時はエラー
- サウンドのメタデータ完全解析（MP3 の rate/sampleCount などは既定値）
- ローカル変数とグローバル変数の同名参照（v0 は衝突禁止）
- カタログ外の opcode を含む既存 `.sb3` の逆コンパイル（raw フォールバック）
- ペン以外の拡張機能（カタログ追加で対応可能）
- LLM の Structured Outputs 向けの opcode 別 JSON Schema 生成
  （汎用スキーマはスロットが `additionalProperties` のため strict モード非対応）
- 複数ファイル（1 ターゲット = 1 ファイル）構成
- `control_stop` の `"other scripts in stage"` など legacy 値の一部（カタログは現代 GUI 準拠）
- メニュー動的値の厳密な GUI 準拠（自スプライト除外などは v0 で緩めに検証する箇所がある）
