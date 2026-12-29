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
} from '../src/schema';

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
        return `${categoryName}（種別不問）×${req.count}`;
    }

    const groupName = groupMap.get(req.id)?.name ?? req.id;
    return `${groupName}（複合カテゴリ・種別不問）×${req.count}`;
}

/**
 * マスタデータから AI 参照向け `llms.txt`（Markdown 形式・末尾単一改行）を生成する。
 * 複合カテゴリは `order` 昇順、公式任務は `PERIOD_ORDER` 順かつ各周期内 `order` 昇順で出力し、該当任務が 0 件の周期見出しは省略する。参照先が見つからない要求 ID は ID 文字列をそのまま出力する。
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
        `- リポジトリ: ${APP_META.REPOSITORY_URL} （計算ロジック概要: \`docs/calculation_logic.md\`、詳細: \`src/domain/\`）`,
    );
    lines.push(`- マスタ最終更新日: ${input.updatedAt}`);
    lines.push(`- 収録公式任務数: ${input.missions.length}件`);
    lines.push('');

    lines.push('## URLクエリ仕様');
    lines.push('');
    lines.push(
        `クエリパラメータで任務を指定すると選択状態が復元され、最大${LIMITS.SELECTED_MISSIONS_MAX}件（重複不可）まで計算対象となる。`,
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
    lines.push(`- 例: ${siteUrl}?base=m_ms_fw2&aux=m_ms_fd8`);
    lines.push('');

    lines.push('## データ範囲');
    lines.push('');
    lines.push(
        '- 本データに収録しているのは廃棄条件のみ。廃棄以外の達成条件、任務の前提・後続関係、同時受注可否、期間限定任務の開催状況は含まない。',
    );
    lines.push(
        '- 同名の任務が存在するため、任務の特定には下記一覧の任務IDを用いる。',
    );
    lines.push('');
    lines.push('### 複合カテゴリ定義');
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
