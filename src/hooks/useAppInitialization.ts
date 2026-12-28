import { useEffect } from 'react';
import { parseSelectionParams } from '../domain';
import { SELECTION_QUERY_PARAMS } from '../schema';
import { clearSelectionQueryParams } from '../browser';
import { useStore, selectAllMissions } from '../store';

/**
 * アプリ起動時の初期化（ユーザーデータ読み込み、選択状態・フィルタ復元、URL クエリ取り込み、About 初回表示判定）を行う。
 * - URL クエリによる選択取り込みと、選択状態・フィルタの復元および初期化は `selectionInitialized` が `false` の間に一度だけ実行する。
 * - クエリに有効な選択がある場合は選択状態を置換しフィルタを初期化する。SessionStorage への保存が成功した場合のみ `history.replaceState` でクエリを除去し、失敗時はクエリを残す。
 * - クエリはあるが有効な選択がない場合は SessionStorage から選択状態とフィルタを復元し、クエリを除去する。
 * - クエリ由来の警告は `selectionUrlWarnings` へ設定する。
 */
export function useAppInitialization(): void {
    const initData = useStore((s) => s.initData);
    const initSelection = useStore((s) => s.initSelection);
    const replaceSelection = useStore((s) => s.replaceSelection);
    const setSelectionUrlWarnings = useStore((s) => s.setSelectionUrlWarnings);
    const initAbout = useStore((s) => s.initAbout);
    const initFilters = useStore((s) => s.initFilters);
    const resetFilters = useStore((s) => s.resetFilters);

    useEffect(() => {
        initData();
        const missionIds = new Set(
            selectAllMissions(useStore.getState()).map((m) => m.id),
        );

        // React.StrictMode の開発時二重実行で、クエリ除去後の2回目に初期化が再実行されるのを防ぐ
        if (!useStore.getState().selectionInitialized) {
            const parsed = parseSelectionParams(
                window.location.search,
                missionIds,
            );

            if (parsed.hasParams) {
                setSelectionUrlWarnings(parsed.warnings);
                if (parsed.hasValidSelection) {
                    const saved = replaceSelection(
                        parsed.baseMission,
                        parsed.auxiliaryMissions,
                    );
                    // resetFilters() は hideCleared を変更しないため、先に SessionStorage から復元しておく
                    initFilters();
                    resetFilters();
                    if (saved) {
                        clearSelectionQueryParams(
                            SELECTION_QUERY_PARAMS.BASE,
                            SELECTION_QUERY_PARAMS.AUX,
                        );
                    }
                } else {
                    initSelection(missionIds);
                    initFilters();
                    clearSelectionQueryParams(
                        SELECTION_QUERY_PARAMS.BASE,
                        SELECTION_QUERY_PARAMS.AUX,
                    );
                }
            } else {
                initSelection(missionIds);
                initFilters();
            }
        }

        initAbout();
    }, [
        initData,
        initSelection,
        replaceSelection,
        setSelectionUrlWarnings,
        initAbout,
        initFilters,
        resetFilters,
    ]);
}
