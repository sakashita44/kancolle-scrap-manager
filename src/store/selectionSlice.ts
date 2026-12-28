/**
 * 選択Slice
 * 任務の選択状態管理（ベース / 補助）
 */

import type { StateCreator } from 'zustand';
import type { AppState } from './index';
import { LIMITS, type SelectedMissionEntry } from '../schema';
import { loadSelectedMissions, saveSelectedMissions } from './storage';

// --- 型定義 ---

/**
 * 任務の選択状態（ベース / 補助）を管理する Slice。
 * 選択状態を永続化するアクションは SessionStorage への保存失敗時に `reportStorageWriteFailure` を呼び出し、`dataWarnings` へ警告を追加する。
 */
export interface SelectionSlice {
    baseMission: SelectedMissionEntry | null;
    auxiliaryMissions: SelectedMissionEntry[];
    selectionInitialized: boolean;
    selectionUrlWarnings: string[];

    // アクション
    /**
     * SessionStorage から選択状態を復元し、`selectionInitialized` を `true` にする。
     * `validMissionIds` に含まれない ID の除外・重複排除・上限件数での切り詰めが発生した場合は、補正後の状態で再保存する。
     */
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
    /**
     * 指定任務をベース任務に設定する（補助任務に含まれていた場合はベースへ昇格する）。
     * 既存のベース任務がある場合、合計選択数が `LIMITS.SELECTED_MISSIONS_MAX` 未満のときに限り補助任務へ戻す。
     */
    selectBaseMission: (missionId: string) => void;
    /** ベース任務を解除し、補助任務へ戻す（選択自体からは除外しない）。 */
    deselectBaseMission: () => void;
    /**
     * 指定任務を補助任務に追加する。
     * 合計選択数が `LIMITS.SELECTED_MISSIONS_MAX` に達している場合、または既に選択済み（ベース / 補助）の場合は何もしない。
     */
    selectAuxiliaryMission: (missionId: string) => void;
    deselectAuxiliaryMission: (missionId: string) => void;
    /** 指定任務を選択から完全に除外する（ベース任務であっても補助任務へ戻さずに外す）。 */
    deselectMission: (missionId: string) => void;
    /** 選択済み（ベース / 補助）なら完全に除外し、未選択なら補助任務として追加する。 */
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
> = (set, get) => {
    const saveAndReport = (
        base: SelectedMissionEntry | null,
        aux: SelectedMissionEntry[],
    ): boolean => {
        const ok = persistSelection(base, aux);
        if (!ok) {
            get().reportStorageWriteFailure();
        }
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
                const base =
                    saved.baseMission &&
                    validMissionIds.has(saved.baseMission.missionId)
                        ? saved.baseMission
                        : null;
                const seen = new Set<string>();
                if (base) seen.add(base.missionId);
                const maxAux = base
                    ? LIMITS.SELECTED_MISSIONS_MAX - 1
                    : LIMITS.SELECTED_MISSIONS_MAX;
                const aux: SelectedMissionEntry[] = [];
                for (const entry of saved.auxiliaryMissions) {
                    if (!validMissionIds.has(entry.missionId)) continue;
                    if (seen.has(entry.missionId)) continue;
                    if (aux.length >= maxAux) break;
                    seen.add(entry.missionId);
                    aux.push(entry);
                }

                set({
                    baseMission: base,
                    auxiliaryMissions: aux,
                    selectionInitialized: true,
                });

                const auxChanged =
                    aux.length !== saved.auxiliaryMissions.length ||
                    aux.some(
                        (entry, idx) =>
                            entry.missionId !==
                            saved.auxiliaryMissions[idx]?.missionId,
                    );
                if (base !== saved.baseMission || auxChanged) {
                    saveAndReport(base, aux);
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
            return saveAndReport(baseMission, auxiliaryMissions);
        },

        setSelectionUrlWarnings: (warnings) => {
            set({ selectionUrlWarnings: warnings });
        },

        selectBaseMission: (missionId) => {
            const { auxiliaryMissions, baseMission } = get();
            if (baseMission?.missionId === missionId) return;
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
