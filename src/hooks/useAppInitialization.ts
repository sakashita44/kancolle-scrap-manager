import { useEffect } from 'react';
import { parseSelectionParams } from '../domain';
import { SELECTION_QUERY_PARAMS } from '../schema';
import { clearSelectionQueryParams } from '../browser';
import { useStore, selectAllMissions } from '../store';

export function useAppInitialization(): void {
    const initData = useStore((s) => s.initData);
    const initSelection = useStore((s) => s.initSelection);
    const replaceSelection = useStore((s) => s.replaceSelection);
    const setSelectionUrlWarnings = useStore((s) => s.setSelectionUrlWarnings);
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
    }, [
        initData,
        initSelection,
        replaceSelection,
        setSelectionUrlWarnings,
        initFilters,
        resetFilters,
    ]);
}
