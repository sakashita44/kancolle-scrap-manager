import {
    LIMITS,
    SELECTION_QUERY_PARAMS,
    type SelectedMissionEntry,
} from '../schema';

export interface ParsedSelectionParams {
    hasParams: boolean;
    baseMission: SelectedMissionEntry | null;
    auxiliaryMissions: SelectedMissionEntry[];
    hasValidSelection: boolean;
    warnings: string[];
}

function splitMissionIds(values: string[]): string[] {
    return values
        .flatMap((value) => value.split(','))
        .map((id) => id.trim())
        .filter((id) => id.length > 0);
}

/**
 * URLのクエリ文字列（`?base=...&aux=...`）から任務の選択状態を解析する。
 *
 * - `base`・`aux` のいずれもクエリに含まれない場合は `hasParams: false` を返す
 * - `base` は先頭1件のみを採用し、複数指定された場合は警告を記録する
 * - `aux` はカンマ区切りおよび同名パラメータの複数指定を受け付ける
 * - `base` と `aux` の間・`aux` 内の重複IDは `base` 優先で警告なしに除去する
 * - `validMissionIds` に存在しないIDと選択上限超過分は除外し、`warnings` へ記録する
 * - 有効な任務が1件も得られない場合は `hasValidSelection: false` を返す
 */
export function parseSelectionParams(
    search: string,
    validMissionIds: ReadonlySet<string>,
): ParsedSelectionParams {
    const params = new URLSearchParams(search);
    const hasBaseParam = params.has(SELECTION_QUERY_PARAMS.BASE);
    const hasAuxParam = params.has(SELECTION_QUERY_PARAMS.AUX);

    if (!hasBaseParam && !hasAuxParam) {
        return {
            hasParams: false,
            baseMission: null,
            auxiliaryMissions: [],
            hasValidSelection: false,
            warnings: [],
        };
    }

    const warnings: string[] = [];
    const baseCandidates = splitMissionIds(
        params.getAll(SELECTION_QUERY_PARAMS.BASE),
    );
    const auxCandidates = splitMissionIds(
        params.getAll(SELECTION_QUERY_PARAMS.AUX),
    );

    if (baseCandidates.length > 1) {
        warnings.push(
            `ベース任務が複数指定されたため、先頭の「${baseCandidates[0]}」のみを使用しました。`,
        );
    }

    const invalidIds: string[] = [];
    const seenIds = new Set<string>();
    let baseMission: SelectedMissionEntry | null = null;
    const auxiliaryMissions: SelectedMissionEntry[] = [];
    let overflowCount = 0;

    if (baseCandidates.length > 0) {
        const baseId = baseCandidates[0];
        if (validMissionIds.has(baseId)) {
            baseMission = { missionId: baseId };
            seenIds.add(baseId);
        } else {
            invalidIds.push(baseId);
        }
    }

    const maxAuxCount = LIMITS.SELECTED_MISSIONS_MAX - (baseMission ? 1 : 0);

    for (const auxId of auxCandidates) {
        if (!validMissionIds.has(auxId)) {
            if (!invalidIds.includes(auxId)) {
                invalidIds.push(auxId);
            }
            continue;
        }
        if (seenIds.has(auxId)) {
            continue;
        }
        seenIds.add(auxId);
        if (auxiliaryMissions.length < maxAuxCount) {
            auxiliaryMissions.push({ missionId: auxId });
        } else {
            overflowCount += 1;
        }
    }

    if (invalidIds.length > 0) {
        warnings.push(
            `URLに存在しない任務IDが含まれていたため除外しました: ${invalidIds.join(', ')}`,
        );
    }

    if (overflowCount > 0) {
        warnings.push(
            `選択上限（最大${LIMITS.SELECTED_MISSIONS_MAX}件）を超えた${overflowCount}件の任務を除外しました。`,
        );
    }

    const hasValidSelection =
        baseMission !== null || auxiliaryMissions.length > 0;

    if (!hasValidSelection && warnings.length === 0) {
        warnings.push('URLに有効な任務IDが指定されていません。');
    }

    return {
        hasParams: true,
        baseMission,
        auxiliaryMissions,
        hasValidSelection,
        warnings,
    };
}

export function buildSelectionSearch(selection: {
    baseMission: SelectedMissionEntry | null;
    auxiliaryMissions: SelectedMissionEntry[];
}): string {
    // URLSearchParams は aux の区切りカンマを %2C へエンコードするため手動で組み立てる
    const parts: string[] = [];

    if (selection.baseMission) {
        parts.push(
            `${SELECTION_QUERY_PARAMS.BASE}=${encodeURIComponent(selection.baseMission.missionId)}`,
        );
    }

    if (selection.auxiliaryMissions.length > 0) {
        const encodedAux = selection.auxiliaryMissions
            .map((entry) => encodeURIComponent(entry.missionId))
            .join(',');
        parts.push(`${SELECTION_QUERY_PARAMS.AUX}=${encodedAux}`);
    }

    return parts.length > 0 ? `?${parts.join('&')}` : '';
}

/**
 * ベースURLに選択状態のクエリ文字列を付与したURLを返す。
 * 未選択の場合は `baseUrl` ではなく空文字を返す。
 */
export function buildSelectionUrl(
    baseUrl: string,
    selection: {
        baseMission: SelectedMissionEntry | null;
        auxiliaryMissions: SelectedMissionEntry[];
    },
): string {
    const search = buildSelectionSearch(selection);
    if (!search) return '';
    return `${baseUrl}${search}`;
}
