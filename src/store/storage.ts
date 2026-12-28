import { z } from 'zod/v4';
import {
    STORAGE_KEYS,
    SCHEMA_VERSION,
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

function loadArrayWithValidation<T>(
    kind: StorageKind,
    key: string,
    itemSchema: z.ZodType<T>,
    arrayKey: string,
    options?: LoadArrayOptions,
): { data: T[]; warnings: string[] } {
    const warnings: string[] = [];
    const autoRepair = options?.autoRepair ?? true;
    const storage = getStorage(kind);
    if (!storage) {
        warnings.push(`${key}: 読み込みに失敗しました`);
        return { data: [], warnings };
    }

    let raw: string | null;
    try {
        raw = storage.getItem(key);
    } catch {
        warnings.push(`${key}: 読み込みに失敗しました`);
        return { data: [], warnings };
    }
    if (raw === null) return { data: [], warnings };

    let valid: T[] = [];
    let canRepair = false;
    try {
        const parsed = JSON.parse(raw);

        if (typeof parsed !== 'object' || parsed === null) {
            warnings.push(`${key}: データ形式が不正です`);
            canRepair = true;
        } else {
            const versionMismatch =
                typeof parsed.version === 'string' &&
                parsed.version !== SCHEMA_VERSION;
            const items = parsed[arrayKey];
            if (!Array.isArray(items)) {
                warnings.push(`${key}: ${arrayKey}が配列ではありません`);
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
                            `${key}: ID=${id} のデータが壊れているため除外しました`,
                        );
                    }
                }
                valid = collected;
                canRepair = !versionMismatch;
            }
        }
    } catch (error) {
        warnings.push(`${key}: 読み込みに失敗しました`);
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

export function loadFilterPeriod(): Set<string> {
    const storage = getStorage('session');
    if (!storage) return new Set();
    try {
        const raw = storage.getItem(STORAGE_KEYS.FILTER_PERIOD);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? new Set(arr) : new Set();
    } catch {
        return new Set();
    }
}

export function saveFilterPeriod(periods: Set<string>): void {
    setItem('session', STORAGE_KEYS.FILTER_PERIOD, [...periods]);
}

export function loadFilterCategory(): Set<string> {
    const storage = getStorage('session');
    if (!storage) return new Set();
    try {
        const raw = storage.getItem(STORAGE_KEYS.FILTER_CATEGORY);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? new Set(arr) : new Set();
    } catch {
        return new Set();
    }
}

export function saveFilterCategory(categories: Set<string>): void {
    setItem('session', STORAGE_KEYS.FILTER_CATEGORY, [...categories]);
}

export function loadExpandedMissions(): Set<string> {
    const storage = getStorage('session');
    if (!storage) return new Set();
    try {
        const raw = storage.getItem(STORAGE_KEYS.MISSION_LIST_EXPANDED);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? new Set(arr) : new Set();
    } catch {
        return new Set();
    }
}

export function saveExpandedMissions(ids: Set<string>): void {
    setItem('session', STORAGE_KEYS.MISSION_LIST_EXPANDED, [...ids]);
}

export function clearUserData(): void {
    const storage = getStorage('local');
    if (!storage) return;
    try {
        storage.removeItem(STORAGE_KEYS.USER_CATEGORIES);
        storage.removeItem(STORAGE_KEYS.USER_EQUIPMENTS);
        storage.removeItem(STORAGE_KEYS.USER_MISSIONS);
    } catch {
        console.error('ユーザーデータの削除に失敗しました');
    }
}

export function clearAllData(): void {
    clearUserData();
    const session = getStorage('session');
    if (!session) return;
    try {
        session.removeItem(STORAGE_KEYS.SELECTED_MISSIONS);
        session.removeItem(STORAGE_KEYS.FILTER_PERIOD);
        session.removeItem(STORAGE_KEYS.FILTER_CATEGORY);
        session.removeItem(STORAGE_KEYS.MISSION_LIST_EXPANDED);
    } catch {
        console.error('セッションデータの削除に失敗しました');
    }
}

export function saveAppVersion(version: string): void {
    const storage = getStorage('local');
    if (!storage) return;
    try {
        storage.setItem(STORAGE_KEYS.APP_VERSION, version);
    } catch {
        console.error(`${STORAGE_KEYS.APP_VERSION}: 保存に失敗しました`);
    }
}
