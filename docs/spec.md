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
- **カスタムブロック（mutations）**: 対応する。`procedures_definition` / `procedures_call` と
  `argument_reporter_*` を DSL で書き、prototype shadow ブロック・引数 shadow・mutation はコンパイラが生成する。
- **拡張機能**: 対応する。トップレベル `extensions` で宣言し、拡張ブロックの opcode を使用できる。
  v0 では `pen` を最初の対応拡張としてカタログに持つ（他拡張はカタログ追加で拡張）。
- **アセット**: ソースファイルからの相対パス参照。コンパイラが読み込んで md5 を計算し zip に格納する。
  リポジトリに自作の簡易猫 SVG を同梱し、単体で v0 ゴールを再現できるようにする。
- **モニター・コメント**: v0 では未対応。逆コンパイル時は黙って捨てずエラーにする。
- **クラウド変数**: 対応する（Stage のグローバル変数のみ、数値初期値、最大 10 個）。
  コンパイル時は `project.json` の変数エントリを `[name, value, true]` にし、逆コンパイルは `cloud: true` を出力する。
  実際のオンライン同期は Scratch 実行環境（公式オンライン等）側の機能で、ローカル / ヘッドレスでは普通の変数として動作する。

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
| `variables` | | `[]` | 変数宣言 `{ "name": string, "value": string\|number\|boolean, "cloud"?: true }` |
| `lists` | | `[]` | リスト宣言 `{ "name": string, "value": Scalar[] }` |
| `costumes` | ✓ | — | 1 個以上のコスチューム/背景宣言 |
| `sounds` | | `[]` | 音宣言 |
| `blocks` | | `[]` | トップレベルブロック（スクリプト）の配列 |
| `currentCostume` | | `0` | 表示中のコスチューム番号 |
| `volume` | | `100` | 音量 |
| `layerOrder` | | Stage=0, Sprite=配列順(1..) | レイヤー順（Stage は `0` のみ、Sprite は `1` 以上の整数） |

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
| `SlotValue[]` | スタック入力（要素はブロックのみ）または `procedures_call` の `ARGS` | `"SUBSTACK": [ ... ]` |

補足:

- `true` / `false` はスロット値に書けない（Scratch に真偽値リテラル shadow が存在しないため）。
  真偽値は `operator_equals` などの boolean レポーターで表す。
- 空のスタック入力（`SUBSTACK` を省略、または `[]`）は同じ意味に正規化され、`inputs` から省略される。
- 変数・リスト・ブロードキャストは**名前**で宣言・参照する。ID はコンパイラが決定的に生成する。
  - 変数/リストはカレントターゲットのローカル宣言を先に探し、なければ Stage のグローバル宣言を探す。
  - v0 ではローカル名とグローバル名の衝突を禁止する（曖昧さをなくすため）。
- クラウド変数: Stage の変数宣言に `"cloud": true` を付けると `project.json` では `[name, value, true]` になる
  （Stage のみ。スプライト側では `E_CLOUD_VARIABLE_SCOPE`）。初期値は数値必須（`E_CLOUD_VALUE`）、
  1 プロジェクト最大 10 個（`E_CLOUD_LIMIT`）。逆コンパイルは `cloud: true` を正準形として出力する。
- リテラル値の shadow 生成（どの primitive コードを使うか）はカタログが決める。
  例: `STEPS` は `math_number`（primitive 4）、`MESSAGE` は `text`（primitive 10）。
- メニュー入力は DSL では文字列で書き、コンパイラがメニュー shadow ブロックを生成する
  （例: `looks_switchcostumeto` の `COSTUME: "cat"` → shadow ブロック `looks_costume`）。
  メニューはカタログの定義（固定値または動的: コスチューム名・背景名・音名・他スプライト名など）で検証する。
- メニューがフィールドのブロック（例: `event_whenkeypressed` の `KEY_OPTION`）はフィールドとして直接出力する。
- `data_variable` / `data_listcontents` を明示ブロックとして書いてもよいが、コンパイル時は
  primitive へ正規化し、逆コンパイルは `{ "var": ... }` / `{ "list": ... }` を出力する。
- `control_stop` の mutation（`hasnext`）は `STOP_OPTION` からコンパイラが生成する
  （`"other scripts in sprite"` / legacy `"other scripts in stage"` は stack、それ以外は cap）。
- カスタムブロック（プロシージャ）:

```json
{
  "op": "procedures_definition",
  "PROCCODE": "add %s",
  "ARG_NAMES": ["n"],
  "WARP": false,
  "next": [
    {
      "op": "data_changevariableby",
      "VARIABLE": { "var": "score" },
      "VALUE": { "op": "argument_reporter_string_number", "VALUE": "n" }
    }
  ]
}
```

```json
{ "op": "procedures_call", "PROCCODE": "add %s", "ARGS": [5] }
```

  - `PROCCODE`（必須・空不可）: Scratch のプロシージャコード。`%s`（数値/文字列）、`%n`（数値・legacy）、
    `%b`（真偽値）が引数プレースホルダー。`ARG_NAMES` はプレースホルダーと同数・同順の非空文字列配列で、
    定義内で一意。`ARG_NAMES` を省略できるのは引数 0 個のときだけ。
  - `WARP`（任意・既定 false）: true で warp（画面更新なし）実行。
  - `ARGS`（引数があるとき必須）: プレースホルダーと同順の引数値配列。`%b` には boolean レポーター必須、
    それ以外は文字列/数値リテラルまたはレポーター（boolean 以外）。引数 0 個の呼び出しでは `ARGS` を省略
    （または空配列）。
  - 引数レポーター: `argument_reporter_string_number`（`%s`/`%n` 用）と `argument_reporter_boolean`（`%b` 用）。
    どちらもフィールド `VALUE` に引数名を書く。カスタムブロック定義の本体（入れ子のスタック・レポーター・
    呼び出し引数を含む）の中でのみ使え、参照する引数はその定義のものに限る。
  - コンパイラが `procedures_prototype` shadow、プロトタイプ入力の引数 shadow レポーター、
    `mutation`（`proccode` / `argumentids` / `argumentnames` / `argumentdefaults` / `warp`）を生成する。
    引数 ID は `a1`, `a2`, ... の決定的な値。既定値は `%b` は `"false"`、それ以外は `""`。
  - 定義はターゲット内で `PROCCODE` が一意。呼び出しは同じターゲットの定義を参照する。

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
- カスタムブロック定義は `PROCCODE`、引数があれば `ARG_NAMES`、`WARP` が true のときだけ `WARP: true` を出力する。
  呼び出しは `PROCCODE` と、引数があれば `ARGS` を出力する（0 引数では `ARGS` を省略）。
  `procedures_prototype` や引数 shadow は DSL に出力しない。
  テキスト/数値引数のリテラルは shadow 種別に応じて正準化される（`%s` の数値リテラルは文字列になる）。
- 大文字小文字を VM が区別しないフィールド（例: `EFFECT`, `CURRENTMENU`, `OPERATOR`,
  `WHENGREATERTHANMENU`）は元の値をそのまま出力し、再検証では大文字小文字を無視して照合する。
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

実データは `src/catalog/generated.ts`（標準コア 140 ブロック + `pen` 拡張 13 ブロック）に、
`src/catalog/procedures.ts`（カスタムブロック用 4 ブロック: `procedures_definition`, `procedures_call`,
`argument_reporter_string_number`, `argument_reporter_boolean`）を加えた計 157 ブロック、30 メニュー。
legacy ブロックも含む。scratch-blocks / scratch-gui / scratch-vm 5.0.300 の定義から抽出・検証した。
`pen_menu_colorParam` のフィールド名が `colorParam` である点や、`sensing_current` に
`sensing_currentmenu` が存在しない点などの落とし穴を反映している。
VM が小文字化して比較するメニュー（`EFFECT` 系, `CURRENTMENU`, `OPERATOR`, `WHENGREATERTHANMENU`）は
`caseInsensitive` として大文字小文字の両方を受け付け、`control_stop` は legacy の
`"other scripts in stage"` も受け付ける。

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
- カスタムブロック:
  - `PROCCODE` の欠落・空（`E_PROCCODE`）、`ARG_NAMES` の型/空/重複（`E_ARG_NAMES`, `E_DUPLICATE_ARGUMENT`）、
    プレースホルダー数と `ARG_NAMES` 数の不一致（`E_ARG_ARITY`）、`WARP` の型（`E_WARP`）。
  - 同一ターゲット内の `PROCCODE` 重複定義（`E_DUPLICATE_PROCEDURE`）。
  - 未定義プロシージャの呼び出し（`E_UNDEFINED_PROCEDURE`）、引数の個数不足/超過（`E_MISSING_SLOT` / `E_ARG_COUNT`）、
    引数の型不一致（`E_INPUT_SHAPE`）。
  - プロシージャ本体の外での引数レポーター（`E_ARG_REPORTER_OUTSIDE_PROCEDURE`）、未定義引数（`E_UNDEFINED_ARGUMENT`）、
    引数型とレポーター種別の不一致（`E_ARGUMENT_TYPE`）。
- アセット（コンパイル時）: ファイルが存在しない、拡張子・形式が未対応、名前重複。
- 診断コードは概ね `E_JSON_SYNTAX`, `E_SCHEMA`, `E_UNKNOWN_OPCODE`, `E_UNKNOWN_SLOT`,
  `E_MISSING_SLOT`, `E_INPUT_SHAPE`, `E_INPUT_VALUE`, `E_FIELD_SHAPE`, `E_FIELD_VALUE`,
  `E_UNDEFINED_VARIABLE`, `E_UNDEFINED_LIST`, `E_UNDEFINED_BROADCAST`, `E_MENU_VALUE`,
  `E_UNKNOWN_EXTENSION`, `E_DUPLICATE_EXTENSION`, `E_EXTENSION_NOT_DECLARED`,
  `E_TOP_LEVEL_SHAPE`, `E_NOT_STATEMENT`, `E_NEXT_NOT_ALLOWED`, `E_NESTED_NEXT`,
  `E_NESTED_HAT`, `E_CAP_NOT_LAST`, `E_DUPLICATE_*`, `E_SHADOWED_*`, `E_COSTUME_INDEX`,
  `E_RESERVED_NAME`, `E_CLOUD_VALUE`, `E_CLOUD_LIMIT`, `E_CLOUD_VARIABLE_SCOPE`,
  `E_STAGE_FIRST`, `E_STAGE_COUNT`, `E_ASSET_READ`, `E_ASSET_FORMAT`。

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
  生成されるメニュー shadow ブロック、`procedures_prototype` shadow、その引数 shadow も同じ採番に含める）
- カスタムブロックの引数 ID: 定義ごとに `a1`, `a2`, ...（`procedures_prototype` と `procedures_call` の
  mutation・call 入力キーで共有する）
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
- クラウド変数は Stage の `variables` エントリを `[name, value, true]` として出力する。
- `data_variable` / `data_listcontents` の明示ブロックは primitive `[12/13, name, id]` に圧縮する。
- 数値・色などの shadow primitive コードはカタログ定義に従う
  （4: math_number, 5: positive_number, 6: whole_number, 7: integer, 8: angle, 9: colour, 10: text）。
  占有された shadow の既定値はカタログの Scratch 既定値を使う。
- `control_stop` は `mutation: { tagName: "mutation", children: [], hasnext: "true"|"false" }` を生成。
- カスタムブロック:
  - `procedures_definition` は `inputs.custom_block: [1, protoId]` で `procedures_prototype` shadow を参照。
  - `procedures_prototype` は `shadow: true`, `parent: 定義ID`, `inputs: { argId: [1, argShadowId] }`、
    `mutation: { tagName: "mutation", children: [], proccode, argumentids: JSON文字列, argumentnames: JSON文字列,
    argumentdefaults: JSON文字列, warp: "true"|"false" }`。
  - 引数 shadow は `argument_reporter_string_number` / `argument_reporter_boolean`（`fields.VALUE: [引数名]`）。
  - `procedures_call` は `inputs[argId]` に各引数（`%b` は `[2, reporter]`、`%n` は `math_number` = 4、
    `%s` は `text` = 10 の shadow と reporter）を持ち、
    `mutation: { tagName: "mutation", children: [], proccode, argumentids: JSON文字列, warp: "true"|"false" }`。
    引数 0 個なら `inputs` は空。
- `meta` は固定値 `{ semver: "3.0.0", vm: "5.0.300", agent: "sb3json" }`、`extensions` はソート済み配列。
- アセットは `<md5ext>` 名で zip に格納。`project.json` は UTF-8。
- zip は再現可能（エントリ名ソート、エントリの mtime を固定）。

## 6. 逆コンパイル

- `project.json` の `blocks` からトップレベルブロックを起点に `next` チェーンと `SUBSTACK` をたどり、
  DSL のブロック木へ戻す。
- 圧縮 primitive・メニュー shadow ブロック・占有 shadow を解決し、DSL のリテラル/参照/メニュー値へ戻す。
- `procedures_definition` は `custom_block` の `procedures_prototype`（mutation の `proccode` / `argumentids` /
  `argumentnames` / `warp`）を読み、DSL の `PROCCODE` / `ARG_NAMES` / `WARP` に畳み込む。
  プロトタイプ shadow と引数 shadow は DSL に出力しない。
- `procedures_call` は同一ターゲットの定義表から引数順・型を引き、`inputs[argId]` を `ARGS` 配列に戻す。
  呼び出し先定義が見つからない場合や引数入力が欠けている場合は `DecompileError`。
- 変数/リスト/ブロードキャストの ID を宣言名へ解決する。
- スキーマに存在するが DSL で表現できない情報（モニター、コメント、
  カタログ外 opcode、未知の拡張、トップレベルの変数/リストレポーター、未接続の非 shadow ブロック、
  スプライト側の broadcasts、スプライト側のクラウド変数、数値でないクラウド変数初期値）は
  黙って捨てず `DecompileError` を投げる。Stage のクラウド変数は `cloud: true` として読み込む。
  `data_variable` 等の非圧縮 primitive shadow ブロックも正規化して読み込む。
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
    - `HeadlessSession.step(count)` は 1 呼び出し = 1 VM ティック。レンダラなしでは
      `requestRedraw` が呼ばれずシーケンサが 1 ティック内で時間予算まで複数フレームを
      進めてしまうため、フレーム制御されるゲームを決定的に検証できるよう
      ティック末尾で redraw 要求をエミュレートする。
    - 入力ヘルパー `keyDown(key)` / `keyUp(key)`（`"space"`, `"up arrow"`, `"a"` など）、
      `mouseDown(x, y)` / `mouseUp(x, y)`（480x360 ステージ座標、原点は中央）で
      `sensing_keypressed` / `sensing_mousedown` などをヘッドレスに駆動できる。
- CLI（`npm run sb3json -- <cmd>` / `node src/cli.ts`）:
  - `sb3json validate <file.sb3.json>`
  - `sb3json build <file.sb3.json> [-o out.sb3]`（既定出力: `.sb3.json` を `.sb3` に置換）
  - `sb3json decompile <input.sb3> [-o out.sb3.json]`（`out.sb3.json` と同じディレクトリの `assets/` に展開）
  - `sb3json schema`
- `build` は生成後に `scratch-parser` 検証を通し、失敗すれば出力しない。
  出力先の親ディレクトリは自動作成する。

## 9. テスト戦略と実装状況

`npm test` で 51 テスト（11 ファイル）を実行する。

- `test/schema.test.ts`: 正常/異常ソースの Zod パース、`layerOrder` 制約、JSON Schema 生成の一致、JSON/Zod エラーの行:列。
- `test/validate.test.ts`: 未定義参照、重複、メニュー値（大文字小文字の扱いを含む）、形状不一致、拡張未宣言、
  cap 配置、next 規則など。
- `test/catalog.test.ts`: カタログのメニュー/shadow 参照整合性、`pen_menu_colorParam`、手続きブロックなど重要仕様。
- `test/compile.test.ts`: 生成 `project.json` 構造、決定性、`scratch-parser` 通過、
  ヘッドレス VM（旗→移動→「こんにちは」→2 秒後に消える）、逆コンパイル往復のバイト一致、
  非圧縮 primitive shadow の正規化。
- `test/blocks.test.ts`: 変数/リスト/ブロードキャスト、メニュー shadow、reporter、C ブロック、
  `control_stop` mutation、ペン拡張を含むリッチな往復、VM 実行、逆コンパイルエラー、
  クラウド変数（Stage のみ・数値初期値・最大 10 個、`[name,value,true]` 往復、意味検証）。
- `test/procedures.test.ts`: カスタムブロックの定義・呼び出し・引数（`%s`/`%n`/`%b`）・warp、
  prototype/引数 shadow/mutation の生成、DSL 正準形往復のバイト一致、`scratch-vm` での引数付き実行、
  意味検証エラー、壊れた手続きグラフの逆コンパイルエラー。
- `test/all-blocks.test.ts`: カタログの特殊 4 ブロックを除く全 153 ブロック（コア + ペン + legacy）について、
  最小プロジェクトを生成→コンパイル→`scratch-parser` 検証→逆コンパイル→再コンパイルの
  バイト一致と冪等性を確認する網羅テスト。特殊 4 ブロックは `procedures.test.ts` で検証。
- `test/assets.test.ts`: SVG/WAV/MP3 アセットの読み込み・md5 集約・メタデータ・往復、
  欠落/未対応拡張子/絶対パス/トラバーサルなどのアセットエラー。
- `test/headless.test.ts`: `scratch-parser` ラッパー、疑似タイマー、1 ティック実行、
  キー / マウス入力ヘルパーによる決定的な VM 実行。
- `test/neon-flux.test.ts`: サンプルゲーム NEON FLUX の検証。ソースのコンパイル / `scratch-parser` 通過、
  コミット済み `games/neon-flux/dist/neon-flux.sb3` と再コンパイル結果の一致、
  逆コンパイル→再コンパイルの正準形 / `.sb3` バイト一致、WAV アセット、
  ヘッドレス入力によるタイトル→ステージセレクト（キー / マウス）→開始→重力反転→
  コア取得 / コンボ / HUD 更新→被弾→ゲームオーバー→リトライ→緑の旗リスタート、
  3 ステージ（36 / 44 / 52 コア）の設定・遷移・クリア画面・紙吹雪、
  クラウド変数 `cloudBoard` に保存される TOP 3 スコアのパック / 復元とリーダーボード表示を確認。
- `test/cli.test.ts`: validate/build/decompile の一連の CLI 動作、タイムゾーンを跨いだ
  再現性、失敗時に出力しないこと。
- 実装ファイル: `src/schema/`, `src/catalog/`, `src/procedures.ts`, `src/scope.ts`, `src/validate.ts`,
  `src/compile.ts`, `src/decompile.ts`, `src/assets.ts`, `src/sb3.ts`, `src/headless.ts`, `src/cli.ts`,
  `examples/cat.sb3.json`, `examples/assets/*.svg`。
- 実プロジェクト例: `games/neon-flux/`（sb3json ソース、SVG / WAV アセット、生成スクリプト、
  生成済み `dist/neon-flux.sb3`）。v0 のカタログ範囲（コア + カスタムブロック + pen）と
  クラウド変数 1 個（TOP 3 スコアを 13 桁の数値にパック）を使用し、
  モニター・コメントは使用していない。
- 追加検証として、scratch-vm 同梱の 5 スプライト・ペン拡張・カスタムブロック入り実プロジェクト
  （コメント除去後）を逆コンパイル→再コンパイルし、`scratch-parser` 通過と逆コンパイル冪等性を確認済み。

## 10. 未決事項・v0 対象外

- カスタムブロックの高度な互換性: 引数名の重複、呼び出しの引数省略（既定値へのフォールバック）、
  既存プロジェクトの非標準 `argumentdefaults` の保持（v0 は型ごとの標準既定値に正規化）
- モニター（変数・リストの表示、スライダー、座標）— 逆コンパイル時はエラー
- コメント — 逆コンパイル時はエラー
- クラウド変数のオンライン同期・競合解決は Scratch 実行環境依存（ツールチェーンとヘッドレスでは通常の変数として動作）
- トップレベルの変数/リストレポーター（ブロックとして置かれたもの）— 逆コンパイル時はエラー
- 未接続の非 shadow ブロック、スプライト側の `broadcasts` — 逆コンパイル時はエラー
- サウンドのメタデータ完全解析（MP3 の rate/sampleCount などは既定値）
- ローカル変数とグローバル変数の同名参照（v0 は衝突禁止）
- カタログ外の opcode を含む既存 `.sb3` の逆コンパイル（raw フォールバック）
- ペン以外の拡張機能（カタログ追加で対応可能）
- LLM の Structured Outputs 向けの opcode 別 JSON Schema 生成
  （汎用スキーマはスロットが `additionalProperties` のため strict モード非対応）
- 複数ファイル（1 ターゲット = 1 ファイル）構成
- その他の legacy 値（カタログは現代 GUI 準拠。大文字小文字差と `control_stop` の stage 版は許容）
- メニュー動的値の厳密な GUI 準拠（自スプライト除外などは v0 で緩めに検証する箇所がある）
