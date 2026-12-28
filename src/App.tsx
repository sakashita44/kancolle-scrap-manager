import { useEffect, useMemo, useCallback, useState, useRef } from 'react';
import {
    useStore,
    selectAllMissions,
    selectAllEquipments,
    selectCategoryMap,
    selectEquipmentMap,
    selectMissionMap,
    selectRequirementCategoryGroupMap,
} from './store';
import {
    calculateScrapComparison,
    calculateScrapList,
    analyzeCategoryDeletionImpact,
    buildCategoryDeletionMessage,
    parseSelectionParams,
    buildSelectionUrl,
} from './domain';
import { matchesCategoryFilter } from './domain/missionFilter';
import {
    type Mission,
    type MissionFormValues,
    NOTICE_TYPE_VALUES,
} from './schema';
import { useStorageWatcher } from './hooks';
import { buildAiPrompt, buildScrapResultJson } from './utils';
import appNotices from './data/notices.json';
import masterDataMetadata from './data/masterDataMetadata.json';
import {
    Header,
    ScrapListPanel,
    SelectedMissionsSummary,
    ControlBar,
    MissionList,
    Modal,
    EquipmentManager,
    MissionModal,
    GlobalWarningBanner,
    ConfirmDialog,
    AboutModal,
} from './components';

// --- 確認ダイアログの設定 ---

const CONFIRM_CONFIG: Record<string, { title: string; confirmText: string }> = {
    deleteEquipment: { title: '装備の削除', confirmText: '削除' },
    deleteCategory: { title: 'カテゴリの削除', confirmText: '削除' },
    deleteMission: { title: '任務の削除', confirmText: '削除' },
    resetData: { title: 'データの初期化', confirmText: '初期化' },
};

const DEFAULT_CONFIRM = { title: '確認', confirmText: '実行' };

function getAppBaseUrl(): string {
    return new URL(import.meta.env.BASE_URL, window.location.origin).toString();
}

function clearSelectionQueryParams(): void {
    const url = new URL(window.location.href);
    url.searchParams.delete('base');
    url.searchParams.delete('aux');
    const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(null, '', cleanUrl);
}

export default function App() {
    // --- ストア接続 ---

    const initData = useStore((s) => s.initData);
    const initSelection = useStore((s) => s.initSelection);
    const replaceSelection = useStore((s) => s.replaceSelection);
    const setSelectionUrlWarnings = useStore((s) => s.setSelectionUrlWarnings);
    const initAbout = useStore((s) => s.initAbout);
    const initFilters = useStore((s) => s.initFilters);
    const resetFilters = useStore((s) => s.resetFilters);
    const initExpanded = useStore((s) => s.initExpanded);

    const dataWarnings = useStore((s) => s.dataWarnings);
    const selectionUrlWarnings = useStore((s) => s.selectionUrlWarnings);
    const allMissions = useStore(selectAllMissions);
    const allEquipments = useStore(selectAllEquipments);
    const categoryMap = useStore(selectCategoryMap);
    const equipmentMap = useStore(selectEquipmentMap);
    const missionMap = useStore(selectMissionMap);
    const requirementCategoryGroupMap = useStore(
        selectRequirementCategoryGroupMap,
    );

    const baseMission = useStore((s) => s.baseMission);
    const auxiliaryMissions = useStore((s) => s.auxiliaryMissions);

    const activeModal = useStore((s) => s.activeModal);
    const editingMission = useStore((s) => s.editingMission);
    const confirmDialog = useStore((s) => s.confirmDialog);
    const aboutShown = useStore((s) => s.aboutShown);
    const filterPeriods = useStore((s) => s.filterPeriods);
    const filterCategories = useStore((s) => s.filterCategories);
    const filterText = useStore((s) => s.filterText);

    const openEquipmentModal = useStore((s) => s.openEquipmentModal);
    const openMissionModal = useStore((s) => s.openMissionModal);
    const closeModal = useStore((s) => s.closeModal);
    const openConfirmDialog = useStore((s) => s.openConfirmDialog);
    const closeConfirmDialog = useStore((s) => s.closeConfirmDialog);
    const openAbout = useStore((s) => s.openAbout);
    const markAboutShown = useStore((s) => s.markAboutShown);
    const setFilterText = useStore((s) => s.setFilterText);
    const setFilterPeriods = useStore((s) => s.setFilterPeriods);
    const setFilterCategories = useStore((s) => s.setFilterCategories);

    const saveMission = useStore((s) => s.saveMission);
    const deleteUserEquipment = useStore((s) => s.deleteUserEquipment);
    const deleteUserMission = useStore((s) => s.deleteUserMission);
    const deselectMission = useStore((s) => s.deselectMission);
    const deleteCategoryWithDependents = useStore(
        (s) => s.deleteCategoryWithDependents,
    );
    const resetAllUserData = useStore((s) => s.resetAllUserData);
    const clearSelection = useStore((s) => s.clearSelection);

    const [toastMessage, setToastMessage] = useState<string | null>(null);
    const toastTimerRef = useRef<number | null>(null);

    const showToast = useCallback((message: string) => {
        setToastMessage(message);
        if (toastTimerRef.current !== null) {
            window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => {
            setToastMessage(null);
            toastTimerRef.current = null;
        }, 2500);
    }, []);

    useEffect(() => {
        return () => {
            if (toastTimerRef.current !== null) {
                window.clearTimeout(toastTimerRef.current);
            }
        };
    }, []);

    // --- 初期化 ---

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
                    resetFilters();
                    // SessionStorage への保存に失敗した場合は、リロード時に再復元できるよう URL クエリを残す
                    if (saved) {
                        clearSelectionQueryParams();
                    }
                } else {
                    initSelection(missionIds);
                    initFilters();
                    clearSelectionQueryParams();
                }
            } else {
                initSelection(missionIds);
                initFilters();
            }
        }

        initAbout();
        initExpanded();
    }, [
        initData,
        initSelection,
        replaceSelection,
        setSelectionUrlWarnings,
        initAbout,
        initFilters,
        resetFilters,
        initExpanded,
    ]);

    // --- 他タブでのLocalStorage変更を自動同期 ---

    useStorageWatcher();

    // --- 廃棄リスト計算 ---

    const selectedMissions = useMemo(
        () => ({ baseMission, auxiliaryMissions }),
        [baseMission, auxiliaryMissions],
    );

    const comparisonResult = useMemo(
        () =>
            calculateScrapComparison(
                selectedMissions,
                allMissions,
                equipmentMap,
                categoryMap,
                requirementCategoryGroupMap,
            ),
        [
            selectedMissions,
            allMissions,
            equipmentMap,
            categoryMap,
            requirementCategoryGroupMap,
        ],
    );

    // 全選択任務の統合廃棄リスト
    const allScrapResult = useMemo(() => {
        const allSelectedEntries = [];
        if (baseMission) allSelectedEntries.push(baseMission);
        allSelectedEntries.push(...auxiliaryMissions);
        return calculateScrapList(
            allSelectedEntries,
            allMissions,
            equipmentMap,
            categoryMap,
            requirementCategoryGroupMap,
        );
    }, [
        baseMission,
        auxiliaryMissions,
        allMissions,
        equipmentMap,
        categoryMap,
        requirementCategoryGroupMap,
    ]);

    const allScrapList = allScrapResult.scrapList;

    const getSelectionUrl = useCallback(() => {
        return buildSelectionUrl(getAppBaseUrl(), selectedMissions);
    }, [selectedMissions]);

    const handleCopyResultJson = useCallback(async (): Promise<boolean> => {
        const json = buildScrapResultJson({
            appVersion: __APP_VERSION__,
            masterDataUpdatedAt: masterDataMetadata.updatedAt,
            selectionUrl: getSelectionUrl(),
            baseMission,
            auxiliaryMissions,
            missionMap,
            equipmentMap,
            categoryMap,
            requirementCategoryGroupMap,
            scrapList: allScrapList,
            comparison: comparisonResult.comparison,
            warnings: [
                ...allScrapResult.warnings,
                ...comparisonResult.warnings,
            ],
        });
        try {
            await navigator.clipboard.writeText(json);
            return true;
        } catch {
            showToast('クリップボードへのコピーに失敗しました');
            return false;
        }
    }, [
        getSelectionUrl,
        baseMission,
        auxiliaryMissions,
        missionMap,
        equipmentMap,
        categoryMap,
        requirementCategoryGroupMap,
        allScrapList,
        comparisonResult,
        allScrapResult.warnings,
        showToast,
    ]);

    const handleCopySelectionUrl = useCallback(async (): Promise<boolean> => {
        const url = getSelectionUrl();
        if (!url) return false;
        try {
            await navigator.clipboard.writeText(url);
            return true;
        } catch {
            showToast('クリップボードへのコピーに失敗しました');
            return false;
        }
    }, [getSelectionUrl, showToast]);

    const handleCopyAiPrompt = useCallback(async () => {
        const llmsTxtUrl = new URL('llms.txt', getAppBaseUrl()).toString();
        const prompt = buildAiPrompt(llmsTxtUrl);
        try {
            await navigator.clipboard.writeText(prompt);
            showToast('AI相談用プロンプトをコピーしました');
        } catch {
            showToast('クリップボードへのコピーに失敗しました');
        }
    }, [showToast]);

    // --- フィルタリング ---

    const filteredMissions = useMemo(() => {
        return allMissions.filter((m) => {
            if (filterText && !m.name.includes(filterText)) return false;
            if (filterPeriods.size > 0 && !filterPeriods.has(m.period))
                return false;
            if (filterCategories.size > 0) {
                if (
                    !matchesCategoryFilter(
                        m.reqs,
                        filterCategories,
                        equipmentMap,
                        requirementCategoryGroupMap,
                    )
                )
                    return false;
            }
            return true;
        });
    }, [
        allMissions,
        filterText,
        filterPeriods,
        filterCategories,
        equipmentMap,
        requirementCategoryGroupMap,
    ]);

    // --- フィルタハンドラ（単一選択） ---

    const handleFilterPeriodChange = useCallback(
        (period: string) => {
            if (period === 'ALL' || filterPeriods.has(period)) {
                setFilterPeriods(new Set());
            } else {
                setFilterPeriods(new Set([period]));
            }
        },
        [filterPeriods, setFilterPeriods],
    );

    const handleFilterCategoryChange = useCallback(
        (categoryId: string) => {
            if (categoryId === 'ALL' || filterCategories.has(categoryId)) {
                setFilterCategories(new Set());
            } else {
                setFilterCategories(new Set([categoryId]));
            }
        },
        [filterCategories, setFilterCategories],
    );

    // --- 確認ダイアログ ---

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
                (id) => categoryMap.get(id)?.name ?? '不明',
            );
            const message = buildCategoryDeletionMessage(impact);
            openConfirmDialog('deleteCategory', categoryId, message);
        },
        [openConfirmDialog, allEquipments, allMissions, categoryMap],
    );

    const requestDeleteMission = useCallback(
        (id: string) => {
            openConfirmDialog('deleteMission', id, 'この任務を削除しますか？');
        },
        [openConfirmDialog],
    );

    const requestDataReset = useCallback(() => {
        openConfirmDialog(
            'resetData',
            '',
            'すべてのユーザーデータ（カテゴリ・装備・任務）を削除します。この操作は取り消せません。',
        );
    }, [openConfirmDialog]);

    const executeConfirmedAction = useCallback(() => {
        const { type, id } = confirmDialog;
        switch (type) {
            case 'deleteEquipment':
                deleteUserEquipment(id);
                break;
            case 'deleteCategory':
                deleteCategoryWithDependents(id);
                break;
            case 'deleteMission':
                deselectMission(id);
                deleteUserMission(id);
                break;
            case 'resetData':
                clearSelection();
                resetAllUserData();
                break;
        }
        closeConfirmDialog();
    }, [
        confirmDialog,
        deleteUserEquipment,
        deleteCategoryWithDependents,
        deselectMission,
        deleteUserMission,
        clearSelection,
        resetAllUserData,
        closeConfirmDialog,
    ]);

    // --- 任務保存 ---

    const handleSaveMission = useCallback(
        (formData: MissionFormValues, editingId?: string) => {
            saveMission(formData, editingId);
            closeModal();
        },
        [saveMission, closeModal],
    );

    const handleEditMission = useCallback(
        (mission: Mission) => {
            openMissionModal(mission);
        },
        [openMissionModal],
    );

    // --- About ---

    const isAboutModalOpen = !aboutShown;

    // --- 確認ダイアログの設定 ---

    const confirmConfig = CONFIRM_CONFIG[confirmDialog.type] ?? DEFAULT_CONFIRM;

    // --- フィルタの現在値（select向け） ---
    const currentFilterPeriod =
        filterPeriods.size === 1 ? Array.from(filterPeriods)[0] : 'ALL';
    const currentFilterCategory =
        filterCategories.size === 1 ? Array.from(filterCategories)[0] : 'ALL';

    return (
        <div className="min-h-screen bg-slate-100 text-slate-800 font-sans relative">
            <Header
                onAboutOpen={openAbout}
                onCopyAiPrompt={handleCopyAiPrompt}
                onExport={() => {
                    /* TODO: issue #12 */
                }}
                onImport={() => {
                    /* TODO: issue #12 */
                }}
                onDataReset={requestDataReset}
            />

            {dataWarnings.length > 0 && (
                <GlobalWarningBanner messages={dataWarnings} type="warning" />
            )}

            {selectionUrlWarnings.length > 0 && (
                <GlobalWarningBanner
                    messages={selectionUrlWarnings}
                    type="warning"
                />
            )}

            {NOTICE_TYPE_VALUES.map((level) => {
                const messages = appNotices.notices
                    .filter((notice) => notice.type === level)
                    .map((notice) => notice.message);
                return messages.length > 0 ? (
                    <GlobalWarningBanner
                        key={level}
                        messages={messages}
                        type={level}
                    />
                ) : null;
            })}

            {/* 結果パネルと任務リストを別ペインに分け, 選択操作が結果表示に覆われないようにする */}
            <div className="max-w-7xl mx-auto px-4 pb-20 lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-6 lg:items-start lg:pt-4">
                <aside className="lg:col-start-2 lg:row-start-1 sticky top-0 lg:top-4 z-20 -mx-4 lg:mx-0">
                    <div className="bg-white/95 backdrop-blur shadow-md border-b border-slate-200 lg:border lg:rounded-xl lg:shadow-sm max-h-[45vh] lg:max-h-[calc(100vh-2rem)] overflow-y-auto">
                        <ScrapListPanel
                            scrapList={allScrapList}
                            comparison={comparisonResult.comparison}
                            hasBaseMission={!!baseMission}
                            onCopyJson={handleCopyResultJson}
                        />
                        <SelectedMissionsSummary
                            onCopyUrl={handleCopySelectionUrl}
                        />
                    </div>
                </aside>

                <main className="lg:col-start-1 lg:row-start-1 pt-4 lg:pt-0">
                    <ControlBar
                        filterText={filterText}
                        filterCategory={currentFilterCategory}
                        filterPeriod={currentFilterPeriod}
                        onFilterTextChange={setFilterText}
                        onFilterCategoryChange={handleFilterCategoryChange}
                        onFilterPeriodChange={handleFilterPeriodChange}
                        onEquipmentClick={openEquipmentModal}
                        onMissionClick={() => openMissionModal()}
                    />

                    <div className="mt-4">
                        <MissionList
                            missions={filteredMissions}
                            onDelete={requestDeleteMission}
                            onEdit={handleEditMission}
                        />
                    </div>
                </main>
            </div>

            <Modal
                isOpen={activeModal === 'equipment'}
                title="装備の管理・追加"
                onClose={closeModal}
            >
                <EquipmentManager
                    onDeleteEquipment={requestDeleteEquipment}
                    onDeleteCategory={requestDeleteCategory}
                />
            </Modal>

            <Modal
                isOpen={activeModal === 'mission'}
                title={editingMission ? '任務を編集' : '任務を追加'}
                onClose={closeModal}
            >
                <MissionModal
                    editingMission={editingMission}
                    onSave={handleSaveMission}
                    onCancel={closeModal}
                />
            </Modal>

            <ConfirmDialog
                isOpen={confirmDialog.isOpen}
                title={confirmConfig.title}
                message={confirmDialog.message}
                confirmText={confirmConfig.confirmText}
                cancelText="キャンセル"
                variant="danger"
                onConfirm={executeConfirmedAction}
                onCancel={closeConfirmDialog}
            />

            <AboutModal isOpen={isAboutModalOpen} onClose={markAboutShown} />

            {toastMessage && (
                <div
                    role="status"
                    aria-live="polite"
                    className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-slate-800 text-white text-sm px-4 py-2 rounded-lg shadow-lg"
                >
                    {toastMessage}
                </div>
            )}
        </div>
    );
}
