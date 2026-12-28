import {
    APP_META,
    LIMITS,
    PERIOD_ORDER,
    REQUIREMENT_KIND,
    SELECTION_QUERY_PARAMS,
    type PersistedCategory,
    type PersistedEquipment,
    type PersistedMission,
    type PersistedRequirementCategoryGroup,
    type Period,
    type Requirement,
} from '../schema';

export interface AiContextInput {
    siteUrl: string;
    updatedAt: string;
    categories: PersistedCategory[];
    requirementCategoryGroups: PersistedRequirementCategoryGroup[];
    equipments: PersistedEquipment[];
    missions: PersistedMission[];
}

const PERIOD_LABELS: Record<Period, string> = {
    Daily: 'Daily（デイリー）',
    Weekly: 'Weekly（ウィークリー）',
    Monthly: 'Monthly（マンスリー）',
    Quarterly: 'Quarterly（クォータリー）',
    Yearly: 'Yearly（イヤーリー）',
    OneTime: 'OneTime（単発）',
};

function normalizeSiteUrl(siteUrl: string): string {
    return siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`;
}

function formatRequirement(
    req: Requirement,
    categoryMap: ReadonlyMap<string, PersistedCategory>,
    equipmentMap: ReadonlyMap<string, PersistedEquipment>,
    groupMap: ReadonlyMap<string, PersistedRequirementCategoryGroup>,
): string {
    if (req.kind === REQUIREMENT_KIND.EQUIPMENT) {
        const eq = equipmentMap.get(req.id);
        if (!eq) return `${req.id}×${req.count}`;
        const categoryName = categoryMap.get(eq.categoryId)?.name;
        const categorySuffix = categoryName ? `[${categoryName}]` : '';
        return `${eq.name}${categorySuffix}×${req.count}`;
    }

    if (req.kind === REQUIREMENT_KIND.CATEGORY) {
        const categoryName = categoryMap.get(req.id)?.name ?? req.id;
        return `${categoryName}(種別不問)×${req.count}`;
    }

    const groupName = groupMap.get(req.id)?.name ?? req.id;
    return `${groupName}(複合カテゴリ・種別不問)×${req.count}`;
}

/**
 * 公式マスタデータから AI 向けのコンテキスト文書（`llms.txt` 形式の Markdown）を生成する。
 *
 * - `siteUrl` 末尾に `/` がない場合は補完する
 * - 複合カテゴリと各周期内の任務は `order` 昇順、周期は `PERIOD_ORDER` 順に出力し、該当任務のない周期見出しは省略する
 * - 参照先の装備・カテゴリ・複合カテゴリが見つからない場合は ID をそのまま出力する
 */
export function buildLlmsTxt(input: AiContextInput): string {
    const siteUrl = normalizeSiteUrl(input.siteUrl);
    const categoryMap = new Map(input.categories.map((c) => [c.id, c]));
    const equipmentMap = new Map(input.equipments.map((e) => [e.id, e]));
    const groupMap = new Map(
        input.requirementCategoryGroups.map((g) => [g.id, g]),
    );

    const lines: string[] = [];

    lines.push(`# ${APP_META.NAME}`);
    lines.push('');
    lines.push(
        '> 艦隊これくしょん（艦これ）の複数の工廠廃棄任務を並列遂行する際、必要最小限の廃棄装備リストを算出する Web アプリケーション。',
    );
    lines.push('');
    lines.push(`- 公開URL: ${siteUrl}`);
    lines.push(
        `- リポジトリ: ${APP_META.REPOSITORY_URL} （詳細な計算仕様: \`docs/calculation_logic.md\` / \`src/domain/scrapCalculation.ts\`）`,
    );
    lines.push(`- マスタ最終更新日: ${input.updatedAt}`);
    lines.push(`- 収録公式任務数: ${input.missions.length}件`);
    lines.push('');

    lines.push('## URLによる任務選択の指定方法');
    lines.push('');
    lines.push(
        `クエリパラメータで任務を指定して開くと、ブラウザ側で正確な廃棄リストと過不足が自動計算されます（最大${LIMITS.SELECTED_MISSIONS_MAX}件、重複不可）。`,
    );
    lines.push('');
    lines.push(
        `- 書式: \`?${SELECTION_QUERY_PARAMS.BASE}=<任務ID>&${SELECTION_QUERY_PARAMS.AUX}=<任務ID>,<任務ID>\``,
    );
    lines.push(
        `- \`${SELECTION_QUERY_PARAMS.BASE}\`（任意・1件）: 達成状況の比較基準となるベース任務ID`,
    );
    lines.push(
        `- \`${SELECTION_QUERY_PARAMS.AUX}\`（任意・カンマ区切り）: 並列遂行する補助任務IDの一覧`,
    );
    lines.push('- 組み合わせ例（対空機銃×6の廃棄で両方を同時達成）:');
    lines.push(`  ${siteUrl}?base=m_ms_fw2&aux=m_ms_fd8`);
    lines.push('');

    lines.push('## 廃棄計算ルール（組み合わせ検討の指針）');
    lines.push('');
    lines.push(
        '1. **MAX集計**: 複数の任務が同じ対象を要求する場合、合計ではなく最大値のみ廃棄すれば同時に満たせる。',
    );
    lines.push(
        '2. **3階層包含（一方向）**: 個別装備要求は所属カテゴリの要求数を充足し、個別装備とカテゴリ要求は複合カテゴリの要求数を充足する（逆は不可）。同一カテゴリ内の異なる個別装備同士は重複せず合算される。',
    );
    lines.push(
        '3. **ベース任務比較**: `base` を指定すると、補助任務の廃棄だけでベース任務の要求をどれだけ満たせるかの過不足を確認できる。',
    );
    lines.push(
        '4. **未着手前提**: 計算は各任務の未着手状態（満額）を前提としており、途中進捗（50%/80%達成など）は反映されない。',
    );
    lines.push('');

    lines.push('## 複合カテゴリ定義');
    lines.push('');
    for (const group of [...input.requirementCategoryGroups].sort(
        (a, b) => a.order - b.order,
    )) {
        const memberNames = group.categoryIds
            .map((id) => categoryMap.get(id)?.name ?? id)
            .join(' / ');
        lines.push(`- ${group.name} (${group.id}): ${memberNames}`);
    }
    lines.push('');

    lines.push('## AIによる回答時の注意事項');
    lines.push('');
    lines.push(
        '- 任務を指定するときは必ず下記一覧に記載された正確な任務IDを使用すること。存在しないIDを創作しないこと。',
    );
    lines.push(
        '- 同名の任務が複数存在する（例: 「機種転換」「「特注家具」の調達」など）。要求装備まで同一で一意に特定できない場合は推測で確定せず、候補IDを示して利用者へ確認すること。',
    );
    lines.push(
        '- 本データは廃棄条件のみを収録している。廃棄以外の達成条件（旗艦・改修装備・準備資材・装備消費など）や、任務の前提関係・後続任務の出現条件・同時受注可否・単発任務の達成状況・期間限定任務の開催有無は含まれないため、必要に応じて艦これ Wiki やゲーム内で確認するよう案内すること。',
    );
    lines.push(
        '- 組み合わせ候補には必ず上記のURL書式で選択済みリンクを提示し、最終的な廃棄リストの確認はアプリ上で行うよう案内すること。',
    );
    lines.push('');

    lines.push('## 公式任務一覧');
    lines.push('');
    lines.push(
        '形式: `- <任務ID> | <任務名> | <要求装備（個別装備は[所属カテゴリ]を併記）>`',
    );
    lines.push('');

    for (const period of PERIOD_ORDER) {
        const periodMissions = input.missions
            .filter((m) => m.period === period)
            .sort((a, b) => a.order - b.order);

        if (periodMissions.length === 0) continue;

        lines.push(`### ${PERIOD_LABELS[period]} (${periodMissions.length}件)`);
        lines.push('');

        for (const mission of periodMissions) {
            const reqText = mission.reqs
                .map((req) =>
                    formatRequirement(req, categoryMap, equipmentMap, groupMap),
                )
                .join(', ');
            lines.push(`- ${mission.id} | ${mission.name} | ${reqText}`);
        }
        lines.push('');
    }

    return `${lines.join('\n').trimEnd()}\n`;
}
