import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createStore } from 'zustand';
import { createSelectionSlice, type SelectionSlice } from '../selectionSlice';
import { saveSelectedMissions } from '../storage';

vi.mock('../storage', () => ({
    loadSelectedMissions: vi.fn(() => null),
    saveSelectedMissions: vi.fn(),
}));

function createTestStore() {
    return createStore<SelectionSlice>()((...args) =>
        createSelectionSlice(
            ...(args as Parameters<typeof createSelectionSlice>),
        ),
    );
}

describe('selectionSlice', () => {
    let store: ReturnType<typeof createTestStore>;

    beforeEach(() => {
        vi.clearAllMocks();
        store = createTestStore();
    });

    it('補助任務を選択しベース任務へ切り替えられる', () => {
        store.getState().selectAuxiliaryMission('m1');
        expect(store.getState().auxiliaryMissions).toEqual([
            { missionId: 'm1' },
        ]);

        store.getState().selectBaseMission('m1');
        expect(store.getState().baseMission).toEqual({ missionId: 'm1' });
        expect(store.getState().auxiliaryMissions).toEqual([]);
        expect(saveSelectedMissions).toHaveBeenLastCalledWith({
            baseMission: { missionId: 'm1' },
            auxiliaryMissions: [],
        });
    });

    it('別任務をベースに設定すると旧ベースが補助任務へ移動する', () => {
        store.getState().selectBaseMission('m1');
        store.getState().selectBaseMission('m2');

        expect(store.getState().baseMission).toEqual({ missionId: 'm2' });
        expect(store.getState().auxiliaryMissions).toEqual([
            { missionId: 'm1' },
        ]);
        expect(saveSelectedMissions).toHaveBeenLastCalledWith({
            baseMission: { missionId: 'm2' },
            auxiliaryMissions: [{ missionId: 'm1' }],
        });
    });
});
