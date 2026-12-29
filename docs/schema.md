# データ構造・永続化仕様

この文書は、本アプリのマスタデータ、ユーザーデータ、ブラウザストレージ、URL クエリ、計算結果 JSON のデータ構造、およびバリデーション規則を定める。実装の詳細を確認するときは、`src/schema/`、`src/store/storage.ts`、および `src/utils/scrapResultExport.ts` を参照のこと。

## 共通規約

### 永続化形式とランタイム形式

保存データ（JSON ファイル・LocalStorage・計算結果 JSON）には `source` プロパティを含めてはならない。`source`（`'master'` または `'user'`）は `src/store/index.ts` が実行時に付与する。

- 永続化形式（`PersistedCategory` / `PersistedEquipment` / `PersistedMission` / `PersistedRequirementCategoryGroup`）: ファイルおよび LocalStorage へ保存する形式
- ランタイム形式（`Category` / `Equipment` / `Mission` / `RequirementCategoryGroup`）: 永続化形式へ `source` を付与したメモリ上の形式

マスタデータ JSON およびユーザーデータの各コンテナオブジェクトの `version` は `SCHEMA_VERSION = '2.0.0'` である。

### ID 規則

| データ種別               | プレフィックス | 例                             | 削除可否（詳細は `docs/maintenance.md`）    |
| :----------------------- | :------------- | :----------------------------- | :------------------------------------------ |
| 公式カテゴリ             | `m_cat_`       | `m_cat_small_caliber_main_gun` | 不可（廃止時は名称を「【廃止】...」へ変更） |
| 公式要求カテゴリグループ | `m_rcg_`       | `m_rcg_radar`                  | 不可（廃止時は名称を「【廃止】...」へ変更） |
| 公式装備                 | `m_eq_`        | `m_eq_1`                       | 不可（廃止時は名称を「【廃止】...」へ変更） |
| 公式任務                 | `m_ms_`        | `m_ms_fd7`、`m_ms_2612_f1`     | 原則不可（終了した期間限定任務は削除運用）  |
| ユーザー定義カテゴリ     | `u_cat_`       | `u_cat_<uuid>`                 | 可                                          |
| ユーザー定義装備         | `u_eq_`        | `u_eq_<uuid>`                  | 可                                          |
| ユーザー定義任務         | `u_ms_`        | `u_ms_<uuid>`                  | 可                                          |
| ユーザー定義メモ         | `u_memo_`      | `u_memo_<uuid>`                | 可                                          |

公式 ID を新規採番する際の形式と採番元については、`scripts/README.md` の ID 体系を参照のこと。ユーザー定義データの ID には `crypto.randomUUID()` を用いる。発行済みの ID は変更してはならない。削除した ID も再利用してはならない。

### バリデーション規則

#### 入力制限と危険パターン

定数は `src/schema/constants.ts` の `LIMITS` に、共通型（`safeString` など）とスキーマは `src/schema/base.ts` および `src/schema/forms.ts` に定義されている。

- 装備名: 1〜40 文字、同一名重複不可
- カテゴリ名・要求カテゴリグループ名: 1〜20 文字、同一名重複不可
- 任務名: 1〜50 文字（フォーム入力時は同一名重複不可。公式マスタデータでは同名任務を許容する）
- 1 任務あたりの要求件数: 1〜10 件（同一 `kind:id` の重複不可）
- 1 要求あたりの必要数（マスタ・フォーム共通）: 1〜30 の整数
- 任務の同時選択数: 最大 8 件
- 廃棄メモ件数: 最大 10 件
- 廃棄メモ名: 1〜30 文字
- 1 メモあたりの登録任務数: 最大 8 件（同一任務 ID の重複不可）
- 1 メモあたりの登録装備項目数: 最大 30 件（同一 `kind:id` の重複不可）
- 廃棄メモのカウント値: 0〜999 の整数
- 危険文字列検査（`safeString`）: `<script`・`<iframe`・`javascript:`・`on<word>=`（大文字小文字不問）を拒否する。

#### 検証タイミング

- ビルド前検証: `npm run validate:data`（`npm run build` の `prebuild` でも実行される）がマスタ 4 ファイル（`categories.json`・`equipments.json`・`requirementCategoryGroups.json`・`missions.json`）のスキーマおよび参照整合性と、`notices.json` のスキーマを検証する。`masterDataMetadata.json` は自動検証の対象外である。
- 実行時検証: LocalStorage 読み込み時および他タブ同期時の破損データ除外と自動修復の方針は `docs/error_handling.md` を参照のこと。

## 媒体別のデータ形式

### マスタデータ形式

`src/data/` 配下の JSON ファイルはすべてビルド時に静的インポートされる。

#### `categories.json`

- トップレベル: `version`（文字列）、`categories`（配列）
- 要素（`.strict()`）: `id`（`categoryIdSchema`）、`name`（`safeString`）、`order`（0 以上の整数）
- 配列制約: `id` と `name` の重複を禁止する。

#### `equipments.json`

- トップレベル: `version`（文字列）、`equipments`（配列）
- 要素（`.strict()`）: `id`（`equipmentIdSchema`）、`name`（`safeString`）、`categoryId`（`categoryIdSchema`）、`order`（0 以上の整数）
- 配列制約: `id` と `name` の重複を禁止する。

#### `requirementCategoryGroups.json`

`reqs[].kind = "categoryGroup"` が参照する定義であり、UI 上では「複合カテゴリ」と表記される。

- トップレベル: `version`（文字列）、`requirementCategoryGroups`（配列）
- 要素（`.strict()`）: `id`（`m_rcg_` プレフィックスの後に 1 文字以上必須）、`name`（`safeString`、20 文字以内）、`categoryIds`（1 件以上・重複禁止のカテゴリ ID 配列）、`order`（0 以上の整数）
- 配列制約: `id` と `name` の重複を禁止する。

#### `missions.json`

- トップレベル: `version`（文字列）、`missions`（配列）
- 要素（`.strict()`）: `id`（`missionIdSchema`）、`name`（`safeString`）、`period`（`Daily` / `Weekly` / `Monthly` / `Quarterly` / `Yearly` / `OneTime`）、`order`（0 以上の整数）、`reqs`（要求配列）
- `reqs` の要素: `kind`（`category` / `equipment` / `categoryGroup`）、`id`（1 文字以上の文字列）、`count`（1〜30 の整数）
- 配列制約: `id` の重複を禁止する。同名任務は公式データ上許容される。
- `order` の採番: `scripts/build_masters.py` が period 順・Wiki ID 順の全体連番（0 からの昇順）を割り振る。`selectAllMissions` は `source`（`master`、`user` の順）を最優先キー、同一 `source` 内の `order` の昇順を第 2 キーとして並べる。

#### `notices.json`

- トップレベル: `version`（文字列）、`notices`（配列）
- 要素（`.strict()`）: `id`（1 文字以上の文字列）、`type`（`critical` / `error` / `warning` / `info`）、`message`（`safeString`）
- 配列制約: `id` の重複を禁止する。
- `type` の運用上の位置づけは `docs/error_handling.md` を参照のこと。

#### `masterDataMetadata.json`

- `updatedAt`: マスタデータの最終更新日（`YYYY-MM-DD` 形式）。更新判定と保守手順は `docs/maintenance.md` に定める。

### ブラウザストレージ仕様

すべてのキー名は `src/schema/constants.ts` の `STORAGE_KEYS` で管理する。

#### LocalStorage（同一ブラウザの全タブで共有）

| キー名                 | 保存形式・型                                            | 既定値（未保存時）                            | 用途                                       |
| :--------------------- | :------------------------------------------------------ | :-------------------------------------------- | :----------------------------------------- |
| `ksp_user_categories`  | `{ version: string, categories: PersistedCategory[] }`  | `{ version: SCHEMA_VERSION, categories: [] }` | ユーザー定義カテゴリ                       |
| `ksp_user_equipments`  | `{ version: string, equipments: PersistedEquipment[] }` | `{ version: SCHEMA_VERSION, equipments: [] }` | ユーザー定義装備                           |
| `ksp_user_missions`    | `{ version: string, missions: PersistedMission[] }`     | `{ version: SCHEMA_VERSION, missions: [] }`   | ユーザー定義任務                           |
| `ksp_cleared_missions` | `{ version: string, missionIds: string[] }`             | `{ version: SCHEMA_VERSION, missionIds: [] }` | クリア済み任務 ID 一覧                     |
| `ksp_scrap_memos`      | `{ version: string, memos: PersistedScrapMemo[] }`      | `{ version: SCHEMA_VERSION, memos: [] }`      | 廃棄メモ（対象任務 ID・廃棄カウント一覧）  |
| `ksp_about_shown`      | 生文字列 `'true'`                                       | 未保存                                        | 初回の「使い方・アプリ情報」表示済みフラグ |
| `ksp_read_notice_ids`  | `string[]`（`${id}:${fnv1a8hex}` 形式の既読キー配列）   | `[]`                                          | お知らせの既読管理                         |
| `ksp_theme`            | 生文字列 `'light'` または `'dark'`                      | 未保存                                        | テーマ設定（未保存時は OS 設定を参照）     |

#### SessionStorage（タブごとに独立）

| キー名                    | 保存形式・型                                                                               | 既定値             | 用途                                       |
| :------------------------ | :----------------------------------------------------------------------------------------- | :----------------- | :----------------------------------------- |
| `ksp_selected_missions`   | `{ baseMission: SelectedMissionEntry \| null, auxiliaryMissions: SelectedMissionEntry[] }` | ベースなし・空配列 | 選択中の任務                               |
| `ksp_filter_period`       | `Period[]`                                                                                 | `[]`               | 周期フィルタの選択状態（複数選択）         |
| `ksp_filter_category`     | `string[]`                                                                                 | `[]`               | 装備カテゴリフィルタの選択状態（複数選択） |
| `ksp_filter_hide_cleared` | `boolean`                                                                                  | `true`             | クリア済み任務を隠すトグルの選択状態       |

`SelectedMissionEntry` の構造は `{ missionId: string }` である。`selectedMissionEntrySchema` には、互換性維持のため `.strict()` を適用していない。選択上限（「入力制限と危険パターン」を参照）は `baseMission` と `auxiliaryMissions` の合計件数に適用される。

### 共有・出力形式

#### 選択状態 URL クエリ

URL パラメータには `base`（ベース任務 ID 1 件）と `aux`（補助任務 ID のカンマ区切りまたは複数指定）を用いる。警告の条件は `docs/error_handling.md`、正規化規則（重複除去・上限超過除外など）は `src/domain/selectionUrl.ts` の TSDoc を参照のこと。

- 選択状態 URL の復元は初回ロード時に実行される。有効な任務が 1 件以上得られた場合は周期・カテゴリ・テキスト検索の絞り込みが初期化され、SessionStorage への保存成功後に `window.history.replaceState` によって `base` と `aux` のみが URL から除去される。有効な任務が 1 件も得られなかった場合は、SessionStorage からの通常復元へフォールバックしたうえで `base` と `aux` が URL から除去される。
- ユーザー定義任務（UI 上の「自作」任務）の ID を含む URL は、復元先にも同一 ID の任務が存在する場合に限り復元される。
- 廃棄メモは選択状態 URL および計算結果 JSON のいずれにも含めない。

#### 計算結果 JSON コピー（`ScrapResultExport`）

「計算結果をコピー」を実行すると、`src/utils/scrapResultExport.ts` の `buildScrapResultJson` が生成した次の構造の JSON 文字列がクリップボードへ書き込まれる。

| フィールド         | 型                                                                | 内容                                                                                                                                                                                    |
| :----------------- | :---------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `selectionUrl`     | `string`                                                          | 現在の選択状態を復元する URL                                                                                                                                                            |
| `selectedMissions` | `{ base: ExportedMission \| null, auxiliary: ExportedMission[] }` | 各任務の `id` / `name` / `period`（英語キー: `Daily`〜`OneTime`）                                                                                                                       |
| `scrapList`        | `ExportedScrapItem[]`                                             | `name`（「（種別不問）」付与済み）、`category`（カテゴリ名）、`count`                                                                                                                   |
| `baseComparison`   | `ExportedComparisonItem[]`（省略可）                              | ベース任務選択時のみ付与。`name`、`baseCount`、`auxiliaryCount`、`difference`、`status`（`'insufficient' \| 'exact' \| 'surplus' \| 'excess'`。定義は `src/domain/scrapComparison.ts`） |
| `warnings`         | `string[]`                                                        | 重複排除済みの警告メッセージ                                                                                                                                                            |
