# NEON FLUX（ネオン・フラックス）

sb3json ツールチェーンだけで制作した、Scratch 3 用の重力反転ネオンアーケードゲームです。
480x360 のステージで、重力を切り替えながら 2 本のレーンを走り抜け、
**24 個のコアを集めてネオングリッドを安定化（クリア）** させます。

- 生成済み `.sb3`: [dist/neon-flux.sb3](dist/neon-flux.sb3)（約 474 KB）
- sb3json ソース: [neon-flux.sb3.json](neon-flux.sb3.json)
- アセット: [assets/](assets/)（SVG 36 点 + 生成 WAV 7 点）
- 生成スクリプト: [tools/generate-assets.ts](tools/generate-assets.ts) / [tools/build-source.ts](tools/build-source.ts)

## すぐに遊ぶ

1. [dist/neon-flux.sb3](dist/neon-flux.sb3) をダウンロードします。
2. Scratch 3 エディタ（https://scratch.mit.edu/projects/editor/）または
   TurboWarp エディタ（https://turbowarp.org/editor）を開きます。
3. 「ファイル」→「コンピューターから読み込む」で `.sb3` を選ぶか、
   ファイルをエディタの画面にドラッグ＆ドロップします。
4. **緑の旗** を押すとタイトル画面になります（音が出ます）。
5. `SPACE` キーかクリックでゲーム開始です。

> 標準の Scratch 3 と同じ 30fps 想定で調整しています。
> TurboWarp で遊ぶ場合もフレームレート設定は 30 のままにしてください。

## 操作

| 画面 | 操作 |
|---|---|
| タイトル | `SPACE` またはクリックで開始 |
| プレイ中 | `SPACE` / `↑` / `↓` / クリックで **重力反転**（床と天井を切り替え） |
| クリア / ゲームオーバー | `SPACE` またはクリックでリトライ |
| いつでも | **緑の旗** でタイトルに戻って最初から（スコア・ライフ・コア・クローン・ペン描画もリセット） |

## ルール

- プレイヤーは左端（x = -150）に固定され、重力の向きだけを切り替えます。
- **コア（金色の回転ダイヤ）** を取るとスコア加算とコア数 +1。
  - スコアは `10 × 現在のコンボ` 点。
  - 取るたびにコンボが +1（最大 **x8**）。
  - 約 3.5 秒（105 フレーム）コアを取らないとコンボは x1 に戻ります。
- **コアを 24 個集めるとクリア**（`CORE STABILIZED / MISSION CLEAR`）。
- **スパイク（床＝マゼンタ、天井＝シアン）** に当たると 1 ダメージ。
  - ライフは 3。被弾でコンボリセット、約 1.3 秒（80 フレーム）の無敵（点滅）になります。
  - 当たったスパイクは砕けて消えるので、無敵切れの連続ヒットは起きません。
- ライフが 0 になると **ゲームオーバー**（`SIGNAL LOST`）。
- コアを集めるほどスクロール速度とスポーン間隔が上がり、終盤はかなり忙しくなります。

## 見た目・手触りの仕掛け

- **レインボーペン・トレイル**: プレイヤー自身がペンダウンし、重力反転の軌跡を
  残しながら色相が回転。コンボが上がるほど線が太くなります。
- **スクロールするネオングリッド**: シームレスなタイル（`GridTile`）を 2 クローンで
  無限スクロール。タイトルではゆっくり、プレイ中は速度に連動します。
- **クローン・パーティクル**: コア取得で金色の破片 5 個、被弾でスパイクの破片 4 個、
  重力反転でスパーク 3 個、クリア画面では紙吹雪（`confetti`）が降り続けます。
  すべて自スプライトのクローンをローカル変数ごと複製する方式で、
  グローバル変数の取り合いなしに決定的に生成しています。
- **画面効果**: 被弾時のホワイトフラッシュ、無敵中のゴースト点滅、
  タイトル / クリア / ゲームオーバーの専用フルスクリーンオーバーレイ。
- **HUD**: 5 桁の 7 セグメント・スコア、コンボメーター、3 つのハート、
  24 個のセグメント式コア同期バー（`SyncPips`）。すべてスプライトの
  コスチューム切り替えで描画し、v0 未対応のモニターは使っていません。
- **手続き生成ディレクター**: 最初の 2 波はチュートリアル（天井のコア列 → 床のスパイク＋コア）、
  以降は LCG（線形合同法）シードで 6 種類のパターン（床/天井の 2〜3 連スパイク＋反対レーンに
  コアの列・波・アーチ）を生成。タイトル画面でシードが進み続けるので、
  開始タイミングによって毎回パターンが変わります。各パターンは必ず
  「スパイクと反対側のレーンにコア」なので、公平に読んで切り返せます。
- **カスタムブロック**: `beginRun` / `finishClear` / `finishOver` / `spawnNext`（Stage）、
  `burst %s` / `fly`（Player）、`spawnWave` / `shatter %s` / `shardFly`（Shard）、
  `spawnWave` / `shatter %s` / `hazardFly`（Hazard）、`makePips`（SyncPips）、
  `confetti` / `floatSpark`（Screen）。クローンの一括生成は `WARP: true` で原子的に実行します。
- **合成音**: BGM（128 BPM・Am–F–C–G の 4 小節ループ、7.5 秒）と、
  反転 / 取得 / 被弾 / 開始 / クリア / ゲームオーバーの効果音をすべて
  `tools/generate-assets.ts` で PCM 合成した WAV として同梱しています。
- **描画非依存の当たり判定**: `touching` ブロック（レンダラ必須）ではなく、
  プレイヤー座標 `px`/`py` と各クローンの座標・レーンから AABB 判定するため、
  ブラウザでもヘッドレス VM でも同じ結果になります。

## ファイル構成

```
games/neon-flux/
├── README.md                 このファイル
├── neon-flux.sb3.json        正準な sb3json ソース（15 ターゲット）
├── assets/                   SVG コスチューム/背景 36 点、WAV 音 7 点
├── dist/neon-flux.sb3        生成済みプレイアブル .sb3
└── tools/
    ├── generate-assets.ts    SVG / WAV の決定的生成器
    └── build-source.ts       ブロック木を組み立てて sb3json を出力
```

ソースは 15 ターゲット構成です:
`Stage`, `Player`, `Shard`, `Hazard`, `GridTile`, `Screen`, `Flash`,
`SyncPips`, `LifeMeter`, `ComboMeter`, `Score10k`, `Score1k`, `Score100`, `Score10`, `Score1`。

## 再生成と検証

```sh
# 1. アセット（SVG / WAV）を再生成
node games/neon-flux/tools/generate-assets.ts

# 2. sb3json ソースを再生成
node games/neon-flux/tools/build-source.ts

# 3. 検証して .sb3 をビルド（scratch-parser 検証込み）
npm run sb3json -- validate games/neon-flux/neon-flux.sb3.json
npm run sb3json -- build games/neon-flux/neon-flux.sb3.json -o games/neon-flux/dist/neon-flux.sb3

# 4. 全テスト（型チェックを含む場合は先に npm run typecheck）
npm run typecheck
npm test
```

`test/neon-flux.test.ts` が以下を自動検証します。

- sb3json ソース → `.sb3` コンパイル、`scratch-parser` 通過、
  コミット済み `dist/neon-flux.sb3` と再コンパイル結果のバイト一致
- `.sb3` → 逆コンパイル → 再コンパイルで `project.json` と `.sb3` がバイト一致し、
  逆コンパイル結果が冪等（正準形）
- ヘッドレス `scratch-vm` でキー / マウス入力を送信し、
  タイトル → 開始 → 重力反転 → コア 3 個取得（スコア 60・コンボ x4・HUD 更新）→
  スパイク被弾（ライフ減少・無敵・フラッシュ）→ ゲームオーバー →
  リトライ → 緑の旗リスタート
- テスト内の小さなキーボード・オートパイロットで実際に 24 コアを集めてクリアし、
  クリア画面・紙吹雪・24 個の同期バー点灯・クリックリトライまで確認
- BGM を含む WAV アセットの形式と長さ

## ツールチェーン側の追加点

ゲーム制作にあたり、v0 の DSL / カタログ範囲はそのままで足りましたが、
ヘッドレス検証を実ゲーム向けに強化するため `src/headless.ts` に次の最小限の追加を入れました
（詳細は [docs/spec.md](../../docs/spec.md) の第 8・9 節）。

- `HeadlessSession.keyDown(key)` / `keyUp(key)` / `mouseDown(x, y)` / `mouseUp(x, y)`
  （Scratch のキー名・480x360 ステージ座標を受け付ける入力ヘルパー）
- `loadHeadless` の `step()` を **1 呼び出し = 1 VM ティック** に固定
  （レンダラなしでもフレーム制御ゲームを決定的に再生するため、ティックごとに redraw 要求をエミュレート）
- `VmTarget.currentCostume` の型追加

## 補足・制約

- モニター・コメント・クラウド変数・ペン以外の拡張は使っていません（v0 対象外を回避）。
- クローン数は実測最大でも 70 個程度で、Scratch の上限 300 より十分小さくしています。
- BGM のループ更新はフレームカウンタ（222 フレーム ≒ 7.4 秒）で行うため、
  60fps に変更するとテンポとゲーム速度が約 2 倍になります。
- SVG 内のテキストはブラウザの `Arial` / `sans-serif` フォールバックで描画されます。
  環境によって日本語サブタイトルの字形は少し変わりますが、ゲーム進行には影響しません。
