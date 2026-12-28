/**
 * 選択Slice
 * 任務の選択状態管理（ベース / 補助）
 */

import type { StateCreator } from 'zustand';
import type { AppState } from './index';
import { LIMITS, type SelectedMissionEntry } from '../schema';
import { loadSelectedMissions, saveSelectedMissions } from './storage';

// --- 型定義 ---

export interface SelectionSlice {
    baseMission: SelectedMissionEntry | null;
    auxiliaryMissions: SelectedMissionEntry[];
    selectionInitialized: boolean;
    selectionUrlWarnings: string[];

    // アクション
    initSelection: (validMissionIds: Set<string>) => void;
    /**
     * 選択状態を指定値で一括置換し、`selectionInitialized` を `true` にする。
     * 呼び出し元で検証済みの値を渡す前提。戻り値は SessionStorage への保存成否を表す。
     */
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

// --- ヘルパー ---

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

// --- Slice 生成 ---

export const createSelectionSlice: StateCreator<
    AppState,
    [],
    [],
    SelectionSlice
> = (set, get) => ({
    baseMission: null,
    auxiliaryMissions: [],
    selectionInitialized: false,
    selectionUrlWarnings: [],

    initSelection: (validMissionIds) => {
        const saved = loadSelectedMissions();
        if (saved) {
            const base =
                saved.baseMission &&
                validMissionIds.has(saved.baseMission.missionId)
                    ? saved.baseMission
                    : null;
            const aux = saved.auxiliaryMissions.filter((m) =>
                validMissionIds.has(m.missionId),
            );

            set({
                baseMission: base,
                auxiliaryMissions: aux,
                selectionInitialized: true,
            });

            // 無効エントリを除去した場合はストレージも更新
            if (
                base !== saved.baseMission ||
                aux.length !== saved.auxiliaryMissions.length
            ) {
                persistSelection(base, aux);
            }
        } else {
            set({ selectionInitialized: true });
        }
    },

    /**
     * 選択状態を指定値で一括置換し、`selectionInitialized` を `true` にする。
     * 呼び出し元で検証済みの値を渡す前提。戻り値は SessionStorage への保存成否を表す。
     */
    replaceSelection: (baseMission, auxiliaryMissions) => {
        set({
            baseMission,
            auxiliaryMissions,
            selectionInitialized: true,
        });
        return persistSelection(baseMission, auxiliaryMissions);
    },

    setSelectionUrlWarnings: (warnings) => {
        set({ selectionUrlWarnings: warnings });
    },

    selectBaseMission: (missionId) => {
        const { auxiliaryMissions, baseMission } = get();
        const filteredAux = auxiliaryMissions.filter(
            (m) => m.missionId !== missionId,
        );
        const newBase: SelectedMissionEntry = { missionId };

        let newAux = filteredAux;
        if (
            baseMission &&
            totalSelected(newBase, filteredAux) < LIMITS.SELECTED_MISSIONS_MAX
        ) {
            newAux = [...filteredAux, { missionId: baseMission.missionId }];
        }

        set({ baseMission: newBase, auxiliaryMissions: newAux });
        persistSelection(newBase, newAux);
    },

    deselectBaseMission: () => {
        const { baseMission, auxiliaryMissions } = get();
        if (!baseMission) return;
        const newAux = [...auxiliaryMissions, baseMission];
        set({ baseMission: null, auxiliaryMissions: newAux });
        persistSelection(null, newAux);
    },

    selectAuxiliaryMission: (missionId) => {
        const { baseMission, auxiliaryMissions } = get();
        if (
            totalSelected(baseMission, auxiliaryMissions) >=
            LIMITS.SELECTED_MISSIONS_MAX
        ) {
            return;
        }
        if (auxiliaryMissions.some((m) => m.missionId === missionId)) return;
        if (baseMission?.missionId === missionId) return;

        const newAux = [...auxiliaryMissions, { missionId }];
        set({ auxiliaryMissions: newAux });
        persistSelection(baseMission, newAux);
    },

    deselectAuxiliaryMission: (missionId) => {
        const { baseMission, auxiliaryMissions } = get();
        const newAux = auxiliaryMissions.filter(
            (m) => m.missionId !== missionId,
        );
        set({ auxiliaryMissions: newAux });
        persistSelection(baseMission, newAux);
    },

    deselectMission: (missionId) => {
        const { baseMission, auxiliaryMissions } = get();
        if (baseMission?.missionId === missionId) {
            const newAux = auxiliaryMissions;
            set({ baseMission: null });
            persistSelection(null, newAux);
        } else if (auxiliaryMissions.some((m) => m.missionId === missionId)) {
            get().deselectAuxiliaryMission(missionId);
        }
    },

    toggleMission: (missionId) => {
        const { baseMission, auxiliaryMissions } = get();
        if (baseMission?.missionId === missionId) {
            get().deselectMission(missionId);
        } else if (auxiliaryMissions.some((m) => m.missionId === missionId)) {
            get().deselectAuxiliaryMission(missionId);
        } else {
            get().selectAuxiliaryMission(missionId);
        }
    },

    clearSelection: () => {
        set({ baseMission: null, auxiliaryMissions: [] });
        persistSelection(null, []);
    },
});
