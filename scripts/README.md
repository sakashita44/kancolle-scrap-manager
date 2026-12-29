# マスタデータ生成・補助スクリプト

`scripts/` には、艦これ Wiki からマスタデータ JSON を生成する Python スクリプト群と、ビルド・デプロイ用の Node.js / TypeScript スクリプトが配置されている。

## 構成

### 主要ファイル一覧

- `fetch.py`: Wiki ページの HTML を取得し、`input/` へ保存する（手動保存も可能）。
- `parse_equipments.py`: 全カテゴリ・全装備を `intermediate/` へ抽出する。
- `parse_missions.py`: 廃棄任務の生テキストを `intermediate/` へ抽出する。
- `build_masters.py`: `output/missions.json` の順序を正規化して上書き出力し、`output/missions.json` から参照される ID に基づいて `output/categories.json` と `output/equipments.json` を生成する。
- `config/category_registry.json`: Wiki の種別ラベルとカテゴリ ID の対応表。
- `llmsTxt.ts`: `vite.config.ts` のビルド時に呼び出され、`dist/llms.txt` を生成するモジュール。
- `deploy.js`: `npm run deploy` から呼び出され、ブランチが `main` であることと作業ツリーがクリーンであることを確認してから、ビルドと FTP デプロイを実行するスクリプト。

### ディレクトリ構成

```text
scripts/
├── README.md                    # このファイル
├── pyproject.toml               # uv プロジェクト定義
├── .python-version              # Python バージョン指定
├── config/
│   └── category_registry.json   # 種別ラベルとカテゴリ ID の対応表
├── input/                       # HTML 入力ファイル（.gitignore 対象）
├── intermediate/                # 抽出 JSONL（Git 管理）
├── output/                      # 生成 JSON（.gitignore 対象）
├── fetch.py                     # Wiki HTML 取得
├── parse_equipments.py          # 装備一覧パーサー
├── parse_missions.py            # 工廠任務パーサー
├── build_masters.py             # マスタデータビルダー
├── llmsTxt.ts                   # ビルド時の llms.txt 生成
└── deploy.js                    # FTP デプロイスクリプト
```

## ID 体系

| データ種別           | ID フォーマット               | 例                    | 採番元                                    |
| :------------------- | :---------------------------- | :-------------------- | :---------------------------------------- |
| カテゴリ             | `m_cat_<slug>`                | `m_cat_landing_craft` | `config/category_registry.json` の slug   |
| 要求カテゴリグループ | `m_rcg_<slug>`                | `m_rcg_radar`         | `src/data/requirementCategoryGroups.json` |
| 装備                 | `m_eq_<図鑑No.>`              | `m_eq_174`            | 図鑑 No.（安定・一意）                    |
| 任務（通常）         | `m_ms_<wiki_id小文字>`        | `m_ms_f4`             | Wiki 任務 ID                              |
| 任務（期間限定）     | `m_ms_<YYMM>_<wiki_id小文字>` | `m_ms_2612_f1`        | 公開時期 YYMM と Wiki 任務 ID             |

既存の任務は `src/data/missions.json` の公開済み ID を維持すること。

## 準備

### 前提条件

- [uv](https://docs.astral.sh/uv/)（Python バージョンは `scripts/.python-version` と `scripts/pyproject.toml` で解決される）
- Node.js / npm（`llmsTxt.ts`・`deploy.js`・検証コマンド用）

### セットアップ

```bash
cd scripts
uv sync
```

完了確認: エラーなく終了し、`scripts/.venv` が作成される。

## マスタデータ生成手順

### HTML ファイルの準備

`parse_equipments.py` と `parse_missions.py` が参照する入力 HTML を `input/` に配置する。自動取得と手動保存のいずれかを用いる。

#### 自動取得

```bash
cd scripts
uv run python -X utf8 fetch.py
```

`input/equipment_list.html` と `input/factory_missions.html` が取得される。

#### 手動保存

Wiki の構造変更などで `fetch.py` が失敗する場合は、ブラウザで保存した HTML を用いる。

装備一覧:

1. <https://wikiwiki.jp/kancolle/装備一覧(種類別)> をブラウザで開く。
1. ページを保存する（「Web ページ、完全」または「Web ページ、HTML のみ」）。
1. 保存した HTML のファイル名を変更し、`input/equipment_list.html` として配置する。

工廠任務:

1. <https://wikiwiki.jp/kancolle/任務/工廠任務> をブラウザで開く。
1. ページを保存する（「Web ページ、完全」または「Web ページ、HTML のみ」）。
1. 保存した HTML のファイル名を変更し、`input/factory_missions.html` として配置する。

### 装備一覧の抽出

```bash
cd scripts
uv run python -X utf8 parse_equipments.py
```

出力:

- `intermediate/all_categories.jsonl`: 抽出した装備で実際に使用されたカテゴリ一覧。
- `intermediate/all_equipments.jsonl`: 全装備一覧（`id` と `encyclopedia_no`）。

`parse_equipments.py` は `config/category_registry.json` を参照してカテゴリを判定する。種別列に未登録ラベルが 1 件でも含まれる場合、実行は失敗し、`intermediate/` の出力は更新されない。

### 工廠任務の抽出

```bash
cd scripts
uv run python -X utf8 parse_missions.py
```

出力:

- `intermediate/missions_raw.jsonl`: 廃棄任務の生テキスト。

### 廃棄条件の解析

`intermediate/missions_raw.jsonl` を読み取り、各任務の `content` から廃棄条件を判断して `output/missions.json` を作成する。既存の `src/data/missions.json` を参照し、既存条件と矛盾しないことを確認すること。Wiki に掲載されなくなった既存任務（終了した期間限定任務）の扱いは `docs/maintenance.md` に従うこと。

#### 解析ルール

1. 各任務の `content` から廃棄する装備・カテゴリとその数量を特定する。
1. 廃棄対象ではない条件（秘書艦条件、機種転換時の搭載装備、廃棄ではなく保持する準備アイテム）は `reqs` に含めてはならない。
1. 廃棄回数のみの任務（「装備を N 回廃棄」など）および廃棄数の上限がない任務（例: 「資源の再利用」）は出力対象から除外する。
1. 装備名・カテゴリ名に対応する ID には、`intermediate/all_equipments.jsonl` および `intermediate/all_categories.jsonl` に実在する ID を取得して用いる（推測で採番してはならない）。複合カテゴリ要求は `kind` を `"categoryGroup"` とし、`src/data/requirementCategoryGroups.json` の `id`（`m_rcg_`）を用いる。
1. Wiki 本文の略称（艦戦→艦上戦闘機、艦爆→艦上爆撃機、艦攻→艦上攻撃機、水偵→水上偵察機、艦偵→艦上偵察機 など）は正式カテゴリ名へ対応付ける。
1. ID の維持および新規採番は「ID 体系」に従う。

#### 出力フォーマット

```json
{
    "version": "2.0.0",
    "missions": [
        {
            "id": "m_ms_<wiki_id小文字>",
            "name": "任務名",
            "period": "Daily|Weekly|Monthly|Quarterly|Yearly|OneTime",
            "order": 0,
            "reqs": [
                { "kind": "equipment", "id": "m_eq_123", "count": 3 },
                {
                    "kind": "category",
                    "id": "m_cat_small_caliber_main_gun",
                    "count": 5
                },
                { "kind": "categoryGroup", "id": "m_rcg_radar", "count": 2 }
            ]
        }
    ]
}
```

### マスタデータのビルド

`scripts/` ディレクトリで実行する。入力は `output/missions.json` と `intermediate/` の JSONL である。

```bash
cd scripts
uv run python -X utf8 build_masters.py
```

出力:

- `output/missions.json`: period 順・Wiki ID 順で `order` を 0 からの全体連番で再採番し、上書き出力した任務データ。
- `output/categories.json`: `output/missions.json` が参照するカテゴリのみ。
- `output/equipments.json`: `output/missions.json` が明示参照する装備のみ。

### マスタデータの適用と検証

プロジェクトルートへ戻り、差分を確認してから `src/data/` へ反映する。

注意: `build_masters.py` は `output/missions.json` が参照するカテゴリ・装備のみを Wiki 上の名称で抽出し、カテゴリ・装備の `order` も再採番する。一括コピーの対象は `missions.json` のみとし、`categories.json` と `equipments.json` は `src/data/` の既存ファイルとの差分を確認して新規エントリのみを追記すること。新規エントリの `order` には既存最大値より大きい値を設定し、既存エントリの ID・廃止表記・`order` を保持すること（規則は `docs/maintenance.md` を参照のこと）。

1. プロジェクトルートへ移動し、`scripts/output/` と `src/data/` の差分を確認する（例: `git diff --no-index src/data/missions.json scripts/output/missions.json`）。
1. 差分を確認したら、`scripts/output/missions.json` を `src/data/missions.json` へコピーする（Bash 例: `cp scripts/output/missions.json src/data/missions.json`、PowerShell 例: `Copy-Item scripts/output/missions.json src/data/missions.json`）。`categories.json` / `equipments.json` は新規エントリのみを手動で追記する。
1. 検証コマンドを実行する。

```bash
npm run validate:data
npm run build
npm test
```

完了確認: いずれのコマンドも終了コード 0 で成功する。画面表示を確認する場合は `npm run dev` を起動し、追加・変更した任務と装備が表示されることを確認する。

マスタデータの内容を変更した後は、`docs/maintenance.md` に従って `src/data/masterDataMetadata.json` の更新日と `src/data/notices.json` の更新告知を更新すること。

## トラブルシューティング

- 「テーブルが見つかりません」: Wiki の HTML 構造が変更された可能性がある。開発者ツールで見出しタグやテーブルの class 名を確認し、パーサーを修正する。
- 「図鑑 No. なし」: 装備行から図鑑番号を取得できていない。HTML 構造を確認する。
- 「未登録の種別ラベル」: `config/category_registry.json` へラベルを追加して `parse_equipments.py` を再実行する。
- `build_masters.py` の参照 ID エラー: エラーメッセージに出力された未登録 ID を `intermediate/` の JSONL または `src/data/requirementCategoryGroups.json` と照合して `output/missions.json` を修正し、`build_masters.py` を再実行する。
- 適用後の `npm run validate:data` 失敗や誤上書き: エラーメッセージから該当する JSON と ID を特定して修正するか、Git の差分から `src/data/` を復元してから差分確認をやり直す。
