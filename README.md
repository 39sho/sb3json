# sb3json

Scratch 3 プロジェクト（`.sb3`）のためのコンパクトな JSON DSL「sb3json」と、
検証・コンパイル・逆コンパイル・ヘッドレステストのツールチェーン。

- 仕様: [docs/spec.md](docs/spec.md)
- スキーマ（Zod 4 が定義元）: [src/schema/index.ts](src/schema/index.ts)
- 生成 JSON Schema: [schema/sb3json.schema.json](schema/sb3json.schema.json)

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

## ステータス

v0 実装中。対応範囲と未決事項は [docs/spec.md](docs/spec.md) を参照。
