import { useMemo, useCallback, useState, useEffect } from 'react';
import {
    useStore,
    selectAllMissions,
    selectAllSelectedIds,
    selectClearedMissionIdSet,
    selectMissionMap,
    selectRequirementLookup,
} from './store';
import {
    calculateScrapOverview,
    buildSelectionUrl,
    evaluateMissionCompatibility,
    getCompatibleMissions,
    matchesCategoryFilter,
} from './domain';
import {
    FILTER_ALL,
    LIMITS,
    NOTICE_TYPE_VALUES,
    PERIOD_ORDER,
    type Mission,
    type MissionFormValues,
    type Period,
} from './schema';
import {
    useAppInitialization,
    useConfirmActions,
    useStorageWatcher,
    useToast,
} from './hooks';
import { getAppBaseUrl } from './browser';
import { buildScrapResultJson } from './utils';
import appNotices from './data/notices.json';
import {
    Header,
    ScrapListPanel,
    SelectedMissionsSummary,
    ControlBar,
    CompatibleMissionsTrigger,
    CompatibleMissionsDrawer,
    MissionList,
    Modal,
    EquipmentManager,
    MissionModal,
    GlobalWarningBanner,
    ConfirmDialog,
    AboutModal,
} from './components';

const CLIPBOARD_ERROR_MESSAGE = 'クリップボードへのコピーに失敗しました';

export default function App() {
    useAppInitialization();
    useStorageWatcher();

    const { toastMessage, showToast } = useToast();
    const {
        confirmDialog,
        confirmConfig,
        closeConfirmDialog,
        requestDeleteEquipment,
        requestDeleteCategory,
        requestDeleteMission,
        requestResetClearedByPeriod,
        requestDataReset,
        executeConfirmedAction,
    } = useConfirmActions();

    const dataWarnings = useStore((s) => s.dataWarnings);
    const selectionUrlWarnings = useStore((s) => s.selectionUrlWarnings);
    const allMissions = useStore(selectAllMissions);
    const requirementLookup = useStore(selectRequirementLookup);
    const missionMap = useStore(selectMissionMap);
    const selectedIds = useStore(selectAllSelectedIds);
    const clearedMissionIdSet = useStore(selectClearedMissionIdSet);

    const baseMission = useStore((s) => s.baseMission);
    const auxiliaryMissions = useStore((s) => s.auxiliaryMissions);

    const activeModal = useStore((s) => s.activeModal);
    const editingMission = useStore((s) => s.editingMission);
    const isAboutOpen = useStore((s) => s.isAboutOpen);
    const filterPeriods = useStore((s) => s.filterPeriods);
    const filterCategories = useStore((s) => s.filterCategories);
    const filterText = useStore((s) => s.filterText);
    const hideCleared = useStore((s) => s.hideCleared);

    const openEquipmentModal = useStore((s) => s.openEquipmentModal);
    const openMissionModal = useStore((s) => s.openMissionModal);
    const closeModal = useStore((s) => s.closeModal);
    const openAbout = useStore((s) => s.openAbout);
    const closeAbout = useStore((s) => s.closeAbout);
    const setFilterText = useStore((s) => s.setFilterText);
    const setFilterPeriods = useStore((s) => s.setFilterPeriods);
    const setFilterCategories = useStore((s) => s.setFilterCategories);
    const setHideCleared = useStore((s) => s.setHideCleared);
    const saveMission = useStore((s) => s.saveMission);
    const toggleMission = useStore((s) => s.toggleMission);
    const toggleMissionCleared = useStore((s) => s.toggleMissionCleared);

    const selectedMissions = useMemo(
        () => ({ baseMission, auxiliaryMissions }),
        [baseMission, auxiliaryMissions],
    );

    const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

    const overview = useMemo(
        () =>
            calculateScrapOverview(
                selectedMissions,
                allMissions,
                requirementLookup,
            ),
        [selectedMissions, allMissions, requirementLookup],
    );

    const compatibilityMap = useMemo(
        () =>
            evaluateMissionCompatibility(
                selectedMissions,
                allMissions,
                allMissions,
                requirementLookup,
                clearedMissionIdSet,
            ),
        [selectedMissions, allMissions, requirementLookup, clearedMissionIdSet],
    );

    const compatibleSuggestions = useMemo(
        () => getCompatibleMissions(allMissions, compatibilityMap),
        [allMissions, compatibilityMap],
    );

    const freeRideCount = useMemo(
        () =>
            compatibleSuggestions.filter(
                (entry) => entry.compatibility.additionalScrapCount <= 0,
            ).length,
        [compatibleSuggestions],
    );

    const [isCompatibleDrawerOpen, setIsCompatibleDrawerOpen] = useState(false);

    useEffect(() => {
        if (selectedIds.length === 0) {
            setIsCompatibleDrawerOpen(false);
        }
    }, [selectedIds.length]);

    const handleToggleCompatibleDrawer = useCallback(() => {
        setIsCompatibleDrawerOpen((prev) => !prev);
    }, []);

    const handleCloseCompatibleDrawer = useCallback(() => {
        setIsCompatibleDrawerOpen(false);
    }, []);

    const clearedCountByPeriod = useMemo(() => {
        const counts = new Map<Period, number>();
        for (const mission of allMissions) {
            if (!clearedMissionIdSet.has(mission.id)) continue;
            counts.set(mission.period, (counts.get(mission.period) ?? 0) + 1);
        }
        return PERIOD_ORDER.filter(
            (period) => (counts.get(period) ?? 0) > 0,
        ).map((period) => ({
            period,
            count: counts.get(period)!,
        }));
    }, [allMissions, clearedMissionIdSet]);

    const clearedCount = useMemo(
        () => clearedCountByPeriod.reduce((sum, entry) => sum + entry.count, 0),
        [clearedCountByPeriod],
    );

    const calcWarningMessages = useMemo(
        () =>
            overview.warnings.map((w) =>
                w.missionName
                    ? `「${w.missionName}」: ${w.message}`
                    : w.message,
            ),
        [overview.warnings],
    );

    const getSelectionUrl = useCallback(
        () => buildSelectionUrl(getAppBaseUrl(), selectedMissions),
        [selectedMissions],
    );

    const copyToClipboard = useCallback(
        async (text: string): Promise<boolean> => {
            if (!text) return false;
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch {
                showToast(CLIPBOARD_ERROR_MESSAGE);
                return false;
            }
        },
        [showToast],
    );

    const handleCopyResultJson = useCallback(() => {
        const json = buildScrapResultJson({
            selectionUrl: getSelectionUrl(),
            baseMission,
            auxiliaryMissions,
            missionMap,
            scrapList: overview.scrapList,
            comparison: overview.comparison,
            warnings: overview.warnings,
        });
        return copyToClipboard(json);
    }, [
        getSelectionUrl,
        baseMission,
        auxiliaryMissions,
        missionMap,
        overview,
        copyToClipboard,
    ]);

    const handleCopySelectionUrl = useCallback(
        () => copyToClipboard(getSelectionUrl()),
        [copyToClipboard, getSelectionUrl],
    );

    const filteredMissions = useMemo(() => {
        return allMissions.filter((m) => {
            if (
                hideCleared &&
                clearedMissionIdSet.has(m.id) &&
                !selectedIdSet.has(m.id)
            )
                return false;
            if (filterText && !m.name.includes(filterText)) return false;
            if (filterPeriods.size > 0 && !filterPeriods.has(m.period))
                return false;
            if (filterCategories.size > 0) {
                if (
                    !matchesCategoryFilter(
                        m.reqs,
                        filterCategories,
                        requirementLookup,
                    )
                )
                    return false;
            }
            return true;
        });
    }, [
        allMissions,
        hideCleared,
        clearedMissionIdSet,
        selectedIdSet,
        filterText,
        filterPeriods,
        filterCategories,
        requirementLookup,
    ]);

    const handleFilterPeriodChange = useCallback(
        (period: string) => {
            if (period === FILTER_ALL || filterPeriods.has(period)) {
                setFilterPeriods(new Set());
            } else {
                setFilterPeriods(new Set([period]));
            }
        },
        [filterPeriods, setFilterPeriods],
    );

    const handleFilterCategoryChange = useCallback(
        (categoryId: string) => {
            if (categoryId === FILTER_ALL || filterCategories.has(categoryId)) {
                setFilterCategories(new Set());
            } else {
                setFilterCategories(new Set([categoryId]));
            }
        },
        [filterCategories, setFilterCategories],
    );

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

    const currentFilterPeriod =
        filterPeriods.size === 1 ? Array.from(filterPeriods)[0] : FILTER_ALL;
    const currentFilterCategory =
        filterCategories.size === 1
            ? Array.from(filterCategories)[0]
            : FILTER_ALL;

    return (
        <div className="min-h-screen bg-slate-100 text-slate-800 font-sans relative">
            <Header onAboutOpen={openAbout} onDataReset={requestDataReset} />

            {dataWarnings.length > 0 && (
                <GlobalWarningBanner messages={dataWarnings} type="warning" />
            )}

            {selectionUrlWarnings.length > 0 && (
                <GlobalWarningBanner
                    messages={selectionUrlWarnings}
                    type="warning"
                />
            )}

            {calcWarningMessages.length > 0 && (
                <GlobalWarningBanner
                    messages={calcWarningMessages}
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

            <div className="max-w-7xl mx-auto px-4 pb-20 lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-6 lg:items-start lg:pt-4">
                <aside className="lg:col-start-2 lg:row-start-1 sticky top-0 lg:top-4 z-20 -mx-4 lg:mx-0">
                    <div className="bg-white/95 backdrop-blur shadow-md border-b border-slate-200 lg:border lg:rounded-xl lg:shadow-sm max-h-[45vh] lg:max-h-[calc(100vh-2rem)] overflow-y-auto">
                        <ScrapListPanel
                            scrapList={overview.scrapList}
                            comparison={overview.comparison}
                            hasBaseMission={!!baseMission}
                            onCopyJson={handleCopyResultJson}
                        />
                        <SelectedMissionsSummary
                            onCopyUrl={handleCopySelectionUrl}
                        />
                        <CompatibleMissionsTrigger
                            suggestionCount={compatibleSuggestions.length}
                            freeRideCount={freeRideCount}
                            selectedCount={selectedIds.length}
                            isOpen={isCompatibleDrawerOpen}
                            onToggle={handleToggleCompatibleDrawer}
                        />
                    </div>
                </aside>

                <main className="lg:col-start-1 lg:row-start-1 pt-4 lg:pt-0 space-y-4">
                    <ControlBar
                        filterText={filterText}
                        filterCategory={currentFilterCategory}
                        filterPeriod={currentFilterPeriod}
                        hideCleared={hideCleared}
                        clearedCount={clearedCount}
                        clearedCountByPeriod={clearedCountByPeriod}
                        onFilterTextChange={setFilterText}
                        onFilterCategoryChange={handleFilterCategoryChange}
                        onFilterPeriodChange={handleFilterPeriodChange}
                        onHideClearedChange={setHideCleared}
                        onResetClearedByPeriod={requestResetClearedByPeriod}
                        onEquipmentClick={openEquipmentModal}
                        onMissionClick={() => openMissionModal()}
                    />

                    <MissionList
                        missions={filteredMissions}
                        compatibilityMap={compatibilityMap}
                        onToggleCleared={toggleMissionCleared}
                        onDelete={requestDeleteMission}
                        onEdit={handleEditMission}
                    />
                </main>
            </div>

            <CompatibleMissionsDrawer
                isOpen={isCompatibleDrawerOpen}
                suggestions={compatibleSuggestions}
                selectedCount={selectedIds.length}
                hasBaseMission={!!baseMission}
                isMaxSelected={
                    selectedIds.length >= LIMITS.SELECTED_MISSIONS_MAX
                }
                disableEscapeClose={
                    activeModal !== null || confirmDialog.isOpen || isAboutOpen
                }
                onSelectMission={toggleMission}
                onClose={handleCloseCompatibleDrawer}
            />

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
                message={confirmDialog.isOpen ? confirmDialog.message : ''}
                confirmText={confirmConfig.confirmText}
                cancelText="キャンセル"
                variant="danger"
                onConfirm={executeConfirmedAction}
                onCancel={closeConfirmDialog}
            />

            <AboutModal isOpen={isAboutOpen} onClose={closeAbout} />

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
