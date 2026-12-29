import type { StateCreator } from 'zustand';
import type { AppState } from './index';
import { LIMITS, STORAGE_KEYS, type SelectedMissionEntry } from '../schema';
import { loadSelectedMissions, saveSelectedMissions } from './storage';

/**
 * 任務の選択状態（ベース / 補助）を管理する Slice。
 * 選択状態を永続化するアクションは `STORAGE_KEYS.SELECTED_MISSIONS` をキーとして保存結果を `recordStorageWriteResult` へ記録する。
 */
export interface SelectionSlice {
    baseMission: SelectedMissionEntry | null;
    auxiliaryMissions: SelectedMissionEntry[];
    selectionInitialized: boolean;
    selectionUrlWarnings: string[];

    initSelection: (validMissionIds: Set<string>) => void;
    /**
     * メモリ上の選択状態を `validMissionIds`・重複排除・上限件数に従って正規化する（ストレージ再読み込みは行わない）。
     * 変更が生じた場合のみストア更新と `sessionStorage` への保存を行う。
     */
    reconcileSelection: (validMissionIds: Set<string>) => void;
    replaceSelection: (
        baseMission: SelectedMissionEntry | null,
        auxiliaryMissions: SelectedMissionEntry[],
    ) => boolean;
    setSelectionUrlWarnings: (warnings: string[]) => void;
    selectBaseMission: (missionId: string) => void;
    deselectBaseMission: () => void;
    selectAuxiliaryMission: (missionId: string) => void;
    deselectAuxiliaryMission: (missionId: string) => void;
    deselectMission: (missionId: string) => void;
    toggleMission: (missionId: string) => void;
    clearSelection: () => void;
}

function persistSelection(
    base: SelectedMissionEntry | null,
    aux: SelectedMissionEntry[],
): boolean {
    return saveSelectedMissions({
        baseMission: base,
        auxiliaryMissions: aux,
    });
}

function totalSelected(
    base: SelectedMissionEntry | null,
    aux: SelectedMissionEntry[],
): number {
    return (base ? 1 : 0) + aux.length;
}

function normalizeSelection(
    baseMission: SelectedMissionEntry | null,
    auxiliaryMissions: SelectedMissionEntry[],
    validMissionIds: Set<string>,
): {
    base: SelectedMissionEntry | null;
    aux: SelectedMissionEntry[];
    changed: boolean;
} {
    const base =
        baseMission && validMissionIds.has(baseMission.missionId)
            ? baseMission
            : null;
    const seen = new Set<string>();
    if (base) seen.add(base.missionId);
    const maxAux = base
        ? LIMITS.SELECTED_MISSIONS_MAX - 1
        : LIMITS.SELECTED_MISSIONS_MAX;
    const aux: SelectedMissionEntry[] = [];
    for (const entry of auxiliaryMissions) {
        if (!validMissionIds.has(entry.missionId)) continue;
        if (seen.has(entry.missionId)) continue;
        if (aux.length >= maxAux) break;
        seen.add(entry.missionId);
        aux.push(entry);
    }

    const auxChanged =
        aux.length !== auxiliaryMissions.length ||
        aux.some(
            (entry, idx) =>
                entry.missionId !== auxiliaryMissions[idx]?.missionId,
        );
    return { base, aux, changed: base !== baseMission || auxChanged };
}

export const createSelectionSlice: StateCreator<
    AppState,
    [],
    [],
    SelectionSlice
> = (set, get) => {
    const saveAndReport = (
        base: SelectedMissionEntry | null,
        aux: SelectedMissionEntry[],
    ): boolean => {
        const ok = persistSelection(base, aux);
        get().recordStorageWriteResult(STORAGE_KEYS.SELECTED_MISSIONS, ok);
        return ok;
    };

    return {
        baseMission: null,
        auxiliaryMissions: [],
        selectionInitialized: false,
        selectionUrlWarnings: [],

        initSelection: (validMissionIds) => {
            const saved = loadSelectedMissions();
            if (saved) {
                const { base, aux, changed } = normalizeSelection(
                    saved.baseMission,
                    saved.auxiliaryMissions,
                    validMissionIds,
                );
                set({
                    baseMission: base,
                    auxiliaryMissions: aux,
                    selectionInitialized: true,
                });
                if (changed) {
                    saveAndReport(base, aux);
                }
            } else {
                set({ selectionInitialized: true });
            }
        },

        reconcileSelection: (validMissionIds) => {
            const { baseMission, auxiliaryMissions } = get();
            const { base, aux, changed } = normalizeSelection(
                baseMission,
                auxiliaryMissions,
                validMissionIds,
            );
            if (!changed) return;
            set({ baseMission: base, auxiliaryMissions: aux });
            saveAndReport(base, aux);
        },

        replaceSelection: (baseMission, auxiliaryMissions) => {
            set({
                baseMission,
                auxiliaryMissions,
                selectionInitialized: true,
            });
            return saveAndReport(baseMission, auxiliaryMissions);
        },

        setSelectionUrlWarnings: (warnings) => {
            set({ selectionUrlWarnings: warnings });
        },

        selectBaseMission: (missionId) => {
            const { auxiliaryMissions, baseMission } = get();
            if (baseMission?.missionId === missionId) return;
            const isAlreadyAux = auxiliaryMissions.some(
                (m) => m.missionId === missionId,
            );
            if (
                !isAlreadyAux &&
                totalSelected(baseMission, auxiliaryMissions) >=
                    LIMITS.SELECTED_MISSIONS_MAX
            ) {
                return;
            }
            const filteredAux = auxiliaryMissions.filter(
                (m) => m.missionId !== missionId,
            );
            const newBase: SelectedMissionEntry = { missionId };

            let newAux = filteredAux;
            if (
                baseMission &&
                totalSelected(newBase, filteredAux) <
                    LIMITS.SELECTED_MISSIONS_MAX
            ) {
                newAux = [...filteredAux, { missionId: baseMission.missionId }];
            }

            set({ baseMission: newBase, auxiliaryMissions: newAux });
            saveAndReport(newBase, newAux);
        },

        deselectBaseMission: () => {
            const { baseMission, auxiliaryMissions } = get();
            if (!baseMission) return;
            const newAux = [...auxiliaryMissions, baseMission];
            set({ baseMission: null, auxiliaryMissions: newAux });
            saveAndReport(null, newAux);
        },

        selectAuxiliaryMission: (missionId) => {
            const { baseMission, auxiliaryMissions } = get();
            if (
                totalSelected(baseMission, auxiliaryMissions) >=
                LIMITS.SELECTED_MISSIONS_MAX
            ) {
                return;
            }
            if (auxiliaryMissions.some((m) => m.missionId === missionId))
                return;
            if (baseMission?.missionId === missionId) return;

            const newAux = [...auxiliaryMissions, { missionId }];
            set({ auxiliaryMissions: newAux });
            saveAndReport(baseMission, newAux);
        },

        deselectAuxiliaryMission: (missionId) => {
            const { baseMission, auxiliaryMissions } = get();
            const newAux = auxiliaryMissions.filter(
                (m) => m.missionId !== missionId,
            );
            set({ auxiliaryMissions: newAux });
            saveAndReport(baseMission, newAux);
        },

        deselectMission: (missionId) => {
            const { baseMission, auxiliaryMissions } = get();
            if (baseMission?.missionId === missionId) {
                const newAux = auxiliaryMissions;
                set({ baseMission: null });
                saveAndReport(null, newAux);
            } else if (
                auxiliaryMissions.some((m) => m.missionId === missionId)
            ) {
                get().deselectAuxiliaryMission(missionId);
            }
        },

        toggleMission: (missionId) => {
            const { baseMission, auxiliaryMissions } = get();
            if (baseMission?.missionId === missionId) {
                get().deselectMission(missionId);
            } else if (
                auxiliaryMissions.some((m) => m.missionId === missionId)
            ) {
                get().deselectAuxiliaryMission(missionId);
            } else {
                get().selectAuxiliaryMission(missionId);
            }
        },

        clearSelection: () => {
            set({ baseMission: null, auxiliaryMissions: [] });
            saveAndReport(null, []);
        },
    };
};
