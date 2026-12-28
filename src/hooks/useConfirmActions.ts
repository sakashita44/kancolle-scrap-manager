import { useCallback } from 'react';
import { analyzeCategoryDeletionImpact } from '../domain';
import type { Period } from '../schema';
import {
    useStore,
    selectAllEquipments,
    selectAllMissions,
    selectGetCategoryName,
    type ConfirmDialogType,
} from '../store';
import { buildCategoryDeletionMessage } from '../utils';

const CONFIRM_CONFIG: Record<
    ConfirmDialogType,
    { title: string; confirmText: string }
> = {
    deleteEquipment: { title: '装備の削除', confirmText: '削除' },
    deleteCategory: { title: 'カテゴリの削除', confirmText: '削除' },
    deleteMission: { title: '任務の削除', confirmText: '削除' },
    resetData: { title: 'データの初期化', confirmText: '初期化' },
    resetClearedPeriod: {
        title: 'クリア済みのリセット',
        confirmText: 'リセット',
    },
};

/**
 * 装備・カテゴリ・任務の削除、周期別クリア済みリセット、および全ユーザーデータ初期化について、確認ダイアログの表示要求と確認後の実行をストアへ橋渡しするフック。
 * - `requestDeleteCategory` は対象カテゴリに属する装備と参照任務の影響を算出し、確認メッセージへ含める。
 * - `executeConfirmedAction` は `confirmDialog.isOpen` が `true` の場合のみ操作を実行してダイアログを閉じる。
 * - `confirmConfig` はダイアログ非表示時に `{ title: '', confirmText: '' }` を返す。
 */
export function useConfirmActions() {
    const confirmDialog = useStore((s) => s.confirmDialog);
    const openConfirmDialog = useStore((s) => s.openConfirmDialog);
    const closeConfirmDialog = useStore((s) => s.closeConfirmDialog);
    const deleteUserEquipment = useStore((s) => s.deleteUserEquipment);
    const deleteUserMission = useStore((s) => s.deleteUserMission);
    const deleteCategoryWithDependents = useStore(
        (s) => s.deleteCategoryWithDependents,
    );
    const resetClearedByPeriod = useStore((s) => s.resetClearedByPeriod);
    const resetAllUserData = useStore((s) => s.resetAllUserData);
    const allEquipments = useStore(selectAllEquipments);
    const allMissions = useStore(selectAllMissions);
    const getCategoryName = useStore(selectGetCategoryName);

    const requestDeleteEquipment = useCallback(
        (id: string) => {
            openConfirmDialog(
                'deleteEquipment',
                id,
                'この装備を削除しますか？',
            );
        },
        [openConfirmDialog],
    );

    const requestDeleteCategory = useCallback(
        (categoryId: string) => {
            const impact = analyzeCategoryDeletionImpact(
                categoryId,
                allEquipments,
                allMissions,
                getCategoryName,
            );
            openConfirmDialog(
                'deleteCategory',
                categoryId,
                buildCategoryDeletionMessage(impact),
            );
        },
        [openConfirmDialog, allEquipments, allMissions, getCategoryName],
    );

    const requestDeleteMission = useCallback(
        (id: string) => {
            openConfirmDialog('deleteMission', id, 'この任務を削除しますか？');
        },
        [openConfirmDialog],
    );

    const requestResetClearedByPeriod = useCallback(
        (period: Period, count: number) => {
            openConfirmDialog(
                'resetClearedPeriod',
                period,
                `${period}のクリア済み状態（${count}件）をリセットしますか？`,
            );
        },
        [openConfirmDialog],
    );

    const requestDataReset = useCallback(() => {
        openConfirmDialog(
            'resetData',
            '',
            'すべてのユーザーデータ（カテゴリ・装備・任務・クリア済み状態）を削除します。この操作は取り消せません。',
        );
    }, [openConfirmDialog]);

    const executeConfirmedAction = useCallback(() => {
        if (!confirmDialog.isOpen) return;
        const { type, id } = confirmDialog;
        switch (type) {
            case 'deleteEquipment':
                deleteUserEquipment(id);
                break;
            case 'deleteCategory':
                deleteCategoryWithDependents(id);
                break;
            case 'deleteMission':
                deleteUserMission(id);
                break;
            case 'resetClearedPeriod':
                resetClearedByPeriod(id as Period);
                break;
            case 'resetData':
                resetAllUserData();
                break;
        }
        closeConfirmDialog();
    }, [
        confirmDialog,
        deleteUserEquipment,
        deleteCategoryWithDependents,
        deleteUserMission,
        resetClearedByPeriod,
        resetAllUserData,
        closeConfirmDialog,
    ]);

    const confirmConfig = confirmDialog.isOpen
        ? CONFIRM_CONFIG[confirmDialog.type]
        : { title: '', confirmText: '' };

    return {
        confirmDialog,
        confirmConfig,
        closeConfirmDialog,
        requestDeleteEquipment,
        requestDeleteCategory,
        requestDeleteMission,
        requestResetClearedByPeriod,
        requestDataReset,
        executeConfirmedAction,
    };
}
