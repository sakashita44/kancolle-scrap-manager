import { useEffect } from 'react';
import { useStore, selectAllMissions } from '../store';
import { STORAGE_KEYS } from '../schema';

const WATCHED_KEYS: ReadonlySet<string> = new Set([
    STORAGE_KEYS.USER_CATEGORIES,
    STORAGE_KEYS.USER_EQUIPMENTS,
    STORAGE_KEYS.USER_MISSIONS,
    STORAGE_KEYS.CLEARED_MISSIONS,
]);

/**
 * 同一オリジンの別タブ・別ウィンドウによる `localStorage` の変更を監視し、ストアのユーザーデータと選択状態を同期する。
 * 他タブの更新や破損データを上書きしないよう、再読み込み時は `autoRepair: false` を指定する。
 */
export function useStorageWatcher(): void {
    const initData = useStore((s) => s.initData);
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

            initData({ autoRepair: false });

            const missionIds = new Set(
                selectAllMissions(useStore.getState()).map((m) => m.id),
            );
            reconcileSelection(missionIds);
        };

        window.addEventListener('storage', handleStorage);
        return () => window.removeEventListener('storage', handleStorage);
    }, [initData, reconcileSelection]);
}
