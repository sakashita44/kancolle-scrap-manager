import { z } from 'zod/v4';
import {
    STORAGE_KEYS,
    SCHEMA_VERSION,
    missionIdSchema,
    persistedCategorySchema,
    persistedEquipmentSchema,
    persistedMissionSchema,
    selectedMissionsSchema,
    type PersistedCategory,
    type PersistedEquipment,
    type PersistedMission,
    type SelectedMissions,
} from '../schema';

type StorageKind = 'local' | 'session';

/** ユーザー定義配列データの読み込みオプション。 */
export interface LoadArrayOptions {
    /**
     * バリデーション失敗や JSON 構文エラー時に、有効な要素のみで localStorage を上書き修復するかどうか。
     * 既定値は `true`。`version` フィールドが文字列かつ `SCHEMA_VERSION` と異なる場合や、
     * ストレージ自体の読み込みに失敗した場合は `true` でも上書きしない。
     */
    autoRepair?: boolean;
}

function getStorage(kind: StorageKind): Storage | null {
    // Web Storage API 仕様では、プロパティへのアクセス自体が SecurityError をスローする場合がある
    try {
        return kind === 'local' ? window.localStorage : window.sessionStorage;
    } catch {
        return null;
    }
}

function getItem<T>(
    kind: StorageKind,
    key: string,
    schema: z.ZodType<T>,
): { data: T | null; error?: string } {
    const storage = getStorage(kind);
    if (!storage) return { data: null, error: `${key}: 読み込みエラー` };
    try {
        const raw = storage.getItem(key);
        if (raw === null) return { data: null };
        const parsed = JSON.parse(raw);
        const result = schema.safeParse(parsed);
        if (result.success) return { data: result.data };
        return { data: null, error: `${key}: バリデーションエラー` };
    } catch {
        return { data: null, error: `${key}: 読み込みエラー` };
    }
}

function setItem(kind: StorageKind, key: string, value: unknown): boolean {
    const storage = getStorage(kind);
    if (!storage) {
        console.error(`${key}: 保存に失敗しました`);
        return false;
    }
    try {
        storage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        console.error(`${key}: 保存に失敗しました`);
        return false;
    }
}

const STORAGE_KEY_LABELS: Record<string, string> = {
    [STORAGE_KEYS.USER_CATEGORIES]: '自作カテゴリ',
    [STORAGE_KEYS.USER_EQUIPMENTS]: '自作装備',
    [STORAGE_KEYS.USER_MISSIONS]: '自作任務',
    [STORAGE_KEYS.CLEARED_MISSIONS]: 'クリア状況',
};

function loadArrayWithValidation<T>(
    kind: StorageKind,
    key: string,
    itemSchema: z.ZodType<T>,
    arrayKey: string,
    options?: LoadArrayOptions,
): { data: T[]; warnings: string[] } {
    const warnings: string[] = [];
    const label = STORAGE_KEY_LABELS[key] ?? key;
    const autoRepair = options?.autoRepair ?? true;
    const storage = getStorage(kind);
    if (!storage) {
        warnings.push(`${label}の読み込みに失敗しました。`);
        return { data: [], warnings };
    }

    let raw: string | null;
    try {
        raw = storage.getItem(key);
    } catch {
        warnings.push(`${label}の読み込みに失敗しました。`);
        return { data: [], warnings };
    }
    if (raw === null) return { data: [], warnings };

    let valid: T[] = [];
    let canRepair = false;
    try {
        const parsed = JSON.parse(raw);

        if (typeof parsed !== 'object' || parsed === null) {
            warnings.push(
                `${label}のデータ形式が不正なため読み込みをスキップしました。`,
            );
            canRepair = true;
        } else {
            const versionMismatch =
                typeof parsed.version === 'string' &&
                parsed.version !== SCHEMA_VERSION;
            const items = parsed[arrayKey];
            if (!Array.isArray(items)) {
                warnings.push(
                    `${label}のデータ形式が不正なため読み込みをスキップしました。`,
                );
                canRepair = !versionMismatch;
            } else {
                const collected: T[] = [];
                for (const item of items) {
                    const result = itemSchema.safeParse(item);
                    if (result.success) {
                        collected.push(result.data);
                    } else {
                        const id =
                            typeof item === 'object' &&
                            item !== null &&
                            'id' in item &&
                            typeof (item as { id: unknown }).id === 'string'
                                ? (item as { id: string }).id
                                : '不明';
                        warnings.push(
                            `${label}（ID=${id}）のデータが破損していたため除外しました。`,
                        );
                    }
                }
                valid = collected;
                canRepair = !versionMismatch;
            }
        }
    } catch (error) {
        warnings.push(`${label}の読み込みに失敗しました。`);
        valid = [];
        canRepair = error instanceof SyntaxError;
    }

    if (autoRepair && canRepair && warnings.length > 0) {
        setItem(kind, key, {
            version: SCHEMA_VERSION,
            [arrayKey]: valid,
        });
    }

    return { data: valid, warnings };
}

export function loadUserCategories(options?: LoadArrayOptions): {
    data: PersistedCategory[];
    warnings: string[];
} {
    return loadArrayWithValidation(
        'local',
        STORAGE_KEYS.USER_CATEGORIES,
        persistedCategorySchema,
        'categories',
        options,
    );
}

export function saveUserCategories(categories: PersistedCategory[]): boolean {
    return setItem('local', STORAGE_KEYS.USER_CATEGORIES, {
        version: SCHEMA_VERSION,
        categories,
    });
}

export function loadUserEquipments(options?: LoadArrayOptions): {
    data: PersistedEquipment[];
    warnings: string[];
} {
    return loadArrayWithValidation(
        'local',
        STORAGE_KEYS.USER_EQUIPMENTS,
        persistedEquipmentSchema,
        'equipments',
        options,
    );
}

export function saveUserEquipments(equipments: PersistedEquipment[]): boolean {
    return setItem('local', STORAGE_KEYS.USER_EQUIPMENTS, {
        version: SCHEMA_VERSION,
        equipments,
    });
}

export function loadUserMissions(options?: LoadArrayOptions): {
    data: PersistedMission[];
    warnings: string[];
} {
    return loadArrayWithValidation(
        'local',
        STORAGE_KEYS.USER_MISSIONS,
        persistedMissionSchema,
        'missions',
        options,
    );
}

export function saveUserMissions(missions: PersistedMission[]): boolean {
    return setItem('local', STORAGE_KEYS.USER_MISSIONS, {
        version: SCHEMA_VERSION,
        missions,
    });
}

/**
 * LocalStorage からクリア済み任務 ID 一覧を読み込み、出現順を保って重複排除して返す。
 * 検証エラーや構文エラー時の扱いは `LoadArrayOptions.autoRepair` に従う。
 */
export function loadClearedMissions(options?: LoadArrayOptions): {
    data: string[];
    warnings: string[];
} {
    const result = loadArrayWithValidation(
        'local',
        STORAGE_KEYS.CLEARED_MISSIONS,
        missionIdSchema,
        'missionIds',
        options,
    );
    return {
        data: Array.from(new Set(result.data)),
        warnings: result.warnings,
    };
}

/** `missionIds` の重複を出現順で排除したうえ、LocalStorage へ保存する。 */
export function saveClearedMissions(missionIds: string[]): boolean {
    return setItem('local', STORAGE_KEYS.CLEARED_MISSIONS, {
        version: SCHEMA_VERSION,
        missionIds: Array.from(new Set(missionIds)),
    });
}

export function loadSelectedMissions(): SelectedMissions {
    const result = getItem(
        'session',
        STORAGE_KEYS.SELECTED_MISSIONS,
        selectedMissionsSchema,
    );
    return result.data ?? null;
}

export function saveSelectedMissions(data: SelectedMissions): boolean {
    if (data === null) {
        const storage = getStorage('session');
        if (!storage) return false;
        try {
            storage.removeItem(STORAGE_KEYS.SELECTED_MISSIONS);
            return true;
        } catch {
            return false;
        }
    }
    return setItem('session', STORAGE_KEYS.SELECTED_MISSIONS, data);
}

export function isAboutShown(): boolean {
    const storage = getStorage('local');
    if (!storage) return false;
    try {
        return storage.getItem(STORAGE_KEYS.ABOUT_SHOWN) === 'true';
    } catch {
        return false;
    }
}

export function saveAboutShown(): void {
    const storage = getStorage('local');
    if (!storage) {
        console.error(`${STORAGE_KEYS.ABOUT_SHOWN}: 保存に失敗しました`);
        return;
    }
    try {
        storage.setItem(STORAGE_KEYS.ABOUT_SHOWN, 'true');
    } catch {
        console.error(`${STORAGE_KEYS.ABOUT_SHOWN}: 保存に失敗しました`);
    }
}

/**
 * LocalStorage から既読お知らせ ID 一覧を `Set<string>` で返す。
 * 未保存・ストレージ利用不可・JSON 構文エラー・配列以外の値の場合は例外を投げず空の `Set` を返す。
 * 配列要素が文字列かどうかのスキーマ検証は行わない。
 */
export function loadReadNoticeIds(): Set<string> {
    return loadStringSet('local', STORAGE_KEYS.READ_NOTICE_IDS);
}

/**
 * `ids` の重複を排除した配列として LocalStorage へ上書き保存する（既存値とのマージは行わない）。
 * 書き込み成否は返さず、失敗時は `console.error` 出力のみ行う。
 */
export function saveReadNoticeIds(ids: Iterable<string>): void {
    setItem('local', STORAGE_KEYS.READ_NOTICE_IDS, [...new Set(ids)]);
}

function loadStringSet(kind: StorageKind, key: string): Set<string> {
    const storage = getStorage(kind);
    if (!storage) return new Set();
    try {
        const raw = storage.getItem(key);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? new Set(arr) : new Set();
    } catch {
        return new Set();
    }
}

export function loadFilterPeriod(): Set<string> {
    return loadStringSet('session', STORAGE_KEYS.FILTER_PERIOD);
}

export function saveFilterPeriod(periods: Set<string>): void {
    setItem('session', STORAGE_KEYS.FILTER_PERIOD, [...periods]);
}

export function loadFilterCategory(): Set<string> {
    return loadStringSet('session', STORAGE_KEYS.FILTER_CATEGORY);
}

export function saveFilterCategory(categories: Set<string>): void {
    setItem('session', STORAGE_KEYS.FILTER_CATEGORY, [...categories]);
}

/** SessionStorage からクリア済み非表示設定を読み込む。保存値が文字列 `'false'` のときのみ `false` を返し、未保存・読み込み失敗・その他の値では `true` を返す。 */
export function loadHideCleared(): boolean {
    const storage = getStorage('session');
    if (!storage) return true;
    try {
        return storage.getItem(STORAGE_KEYS.FILTER_HIDE_CLEARED) !== 'false';
    } catch {
        return true;
    }
}

/** クリア済み非表示設定を SessionStorage へ保存する。書き込み成否は返さず、失敗時は `console.error` 出力のみ行う。 */
export function saveHideCleared(hide: boolean): void {
    setItem('session', STORAGE_KEYS.FILTER_HIDE_CLEARED, hide);
}
