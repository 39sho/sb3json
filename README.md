# sb3json

Scratch 3 プロジェクト（`.sb3`）のためのコンパクトな JSON DSL「sb3json」と、
検証・コンパイル・逆コンパイル・ヘッドレステストのツールチェーン。

- 仕様: [docs/spec.md](docs/spec.md)
- スキーマ（Zod 4 が定義元）: [src/schema/index.ts](src/schema/index.ts)
- 生成 JSON Schema: [schema/sb3json.schema.json](schema/sb3json.schema.json)
- サンプルゲーム: [games/neon-flux/](games/neon-flux/) — **NEON FLUX**（3ステージ制・重力反転ネオンアーケード）

## サンプルゲーム: NEON FLUX

sb3json から生成した完成形のプレイアブルゲームです。

- 生成済み `.sb3`: [games/neon-flux/dist/neon-flux.sb3](games/neon-flux/dist/neon-flux.sb3)
- sb3json ソース: [games/neon-flux/neon-flux.sb3.json](games/neon-flux/neon-flux.sb3.json)
- 遊び方・ルール・仕掛け: [games/neon-flux/README.md](games/neon-flux/README.md)

Scratch 3 / TurboWarp のエディタに `.sb3` を読み込み、緑の旗を押して
スペースかクリックで開始します。ステージセレクト（← → / A D / 画面左右クリック）で
3 つのステージ（36 / 44 / 52 コア）から選び、プレイ中はスペース / ↑ / ↓ / クリックで
重力を反転してコアを集めます。スコア TOP 3 はクラウド変数 `cloudBoard` に保存され、
クリア / ゲームオーバー画面にランキング表示されます（公式 Scratch オンライン時のみ同期。
アップロード直後に同期されない場合は [games/neon-flux/README.md](games/neon-flux/README.md) のトラブルシュートを参照）。

## セットアップ

```sh
npm install
```

Node 26 のネイティブ TypeScript 実行を利用します（ビルド不要）。

## 使い方

```sh
# ソースを検証
npm run sb3json -- validate examples/cat.sb3.json

# .sb3 にコンパイル（scratch-parser 検証を通ってから出力）
npm run sb3json -- build examples/cat.sb3.json -o /tmp/cat.sb3

# .sb3 を sb3json に逆コンパイル（assets/ も展開）
npm run sb3json -- decompile /tmp/cat.sb3 -o /tmp/cat.sb3.json

# JSON Schema を再生成
npm run schema

# 型チェック・テスト
npm run typecheck
npm test
```

最小のソース例（[examples/cat.sb3.json](examples/cat.sb3.json)）:

```json
{
  "sb3json": 1,
  "targets": [
    {
      "isStage": true,
      "name": "Stage",
      "costumes": [
        { "name": "backdrop1", "file": "assets/backdrop.svg", "rotationCenterX": 240, "rotationCenterY": 180 }
      ]
    },
    {
      "isStage": false,
      "name": "Sprite1",
      "costumes": [
        { "name": "cat", "file": "assets/cat.svg", "rotationCenterX": 60, "rotationCenterY": 60 }
      ],
      "blocks": [
        {
          "op": "event_whenflagclicked",
          "next": [
            { "op": "motion_movesteps", "STEPS": 10 },
            { "op": "looks_sayforsecs", "MESSAGE": "こんにちは", "SECS": 2 }
          ]
        }
      ]
    }
  ]
}
```

## ステータスと検証

v0 実装済み。`npm test`（51 テスト / 11 ファイル）で以下を検証します。

- v0 サンプルが `scratch-parser` 6.0.1 を通過し、`scratch-vm` 5.0.300 で
  旗クリック→移動→「こんにちは」→2 秒後に消えることを確認
- カタログ全 157 ブロック（標準コア 140 + カスタムブロック 4 + `pen` 拡張 13、legacy 含む）の
  コンパイル・検証・逆コンパイル往復（特殊 4 ブロックは専用テスト、残り 153 は網羅テスト）
- カスタムブロックの定義・呼び出し・引数（`%s`/`%n`/`%b`）・warp の生成、往復、ヘッドレス実行
- 変数・リスト・ブロードキャスト・C ブロック・メニュー shadow・`control_stop` mutation・
  ペン拡張を含むリッチケースの往復とヘッドレス実行
- SVG / WAV / MP3 アセットの処理とエラー、CLI の一連の動作、タイムゾーンを跨ぐ再現性
- JSON / Zod / 意味検証エラーの行:列表示と、未対応情報の逆コンパイル時エラー
- NEON FLUX: 実 `.sb3` の `scratch-parser` 検証、正準往復（`.sb3` バイト一致）、
  ヘッドレス入力（キー / マウス）→ステージセレクト→重力反転・コア取得・コンボ・被弾・
  ゲームオーバー・リトライ・3 ステージのクリア遷移・緑の旗リスタート・
  クラウド TOP 3 リーダーボードを `test/neon-flux.test.ts` で自動検証
- ステージのクラウド変数（`cloud: true`、Stage のみ・数値初期値・最大 10 個、
  `project.json` では `[name, value, true]`）のコンパイル・逆コンパイル往復・意味検証
- ヘッドレス実行の 1 step = 1 フレーム化と、キー / マウス入力ヘルパー
  （`keyDown` / `keyUp` / `mouseDown` / `mouseUp`）

対応範囲と未決事項は [docs/spec.md](docs/spec.md) を参照。
