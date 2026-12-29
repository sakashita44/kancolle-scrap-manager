import { useEffect } from 'react';
import { useStore, selectAllMissions } from '../store';
import { STORAGE_KEYS } from '../schema';

const WATCHED_KEYS: ReadonlySet<string> = new Set([
    STORAGE_KEYS.USER_CATEGORIES,
    STORAGE_KEYS.USER_EQUIPMENTS,
    STORAGE_KEYS.USER_MISSIONS,
    STORAGE_KEYS.CLEARED_MISSIONS,
    STORAGE_KEYS.SCRAP_MEMOS,
]);

/**
 * 同一オリジンの別タブ・別ウィンドウによる `localStorage` の変更を監視し、`syncFromStorage` で変更された監視対象キー（`event.key === null` の場合は全 5 キー）を再読み込みする。
 * `reconcileSelection` は `event.key === null` または `STORAGE_KEYS.USER_MISSIONS` の変更時にのみ実行する。
 */
export function useStorageWatcher(): void {
    const syncFromStorage = useStore((s) => s.syncFromStorage);
    const reconcileSelection = useStore((s) => s.reconcileSelection);

    useEffect(() => {
        const handleStorage = (event: StorageEvent): void => {
            // Web Storage API 仕様では、window.localStorage へのアクセス自体が SecurityError をスローする場合がある
            try {
                if (event.storageArea !== window.localStorage) return;
            } catch {
                return;
            }
            // Web Storage API 仕様では、storage.clear() 実行時の event.key は null になる
            if (event.key !== null && !WATCHED_KEYS.has(event.key)) return;

            syncFromStorage(event.key);

            if (
                event.key === null ||
                event.key === STORAGE_KEYS.USER_MISSIONS
            ) {
                const missionIds = new Set(
                    selectAllMissions(useStore.getState()).map((m) => m.id),
                );
                reconcileSelection(missionIds);
            }
        };

        window.addEventListener('storage', handleStorage);
        return () => window.removeEventListener('storage', handleStorage);
    }, [syncFromStorage, reconcileSelection]);
}
