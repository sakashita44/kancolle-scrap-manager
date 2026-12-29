import { useEffect, useLayoutEffect, useState } from 'react';
import { Bell, CircleHelp, Database, Moon, Sun } from 'lucide-react';
import { applyTheme, getInitialTheme, hasStoredTheme } from './browser';
import { useAppInitialization, useStorageWatcher, useToast } from './hooks';
import { APP_META, STORAGE_KEYS } from './schema';
import { useStore } from './store';
import {
    isAboutShown,
    loadReadNoticeIds,
    saveAboutShown,
    saveReadNoticeIds,
} from './store/storage';
import notices from './data/notices.json';
import metadata from './data/masterDataMetadata.json';
import { Modal, Warnings } from './components/Common';
import { MissionList } from './components/MissionList';
import { ScrapPlan } from './components/ScrapPlan';
import { DataManager } from './components/DataManager';
import { MemoDock, MemoModal } from './components/MemoDock';

type Panel = 'data' | 'notices' | 'about' | null;

// 同一 ID のマスタ更新告知で本文が差し替わったときに未読ドットを再点灯させるため、ID に本文ハッシュを連結する。
// 32 ビット FNV-1a（定数 0x811c9dc5 / 0x01000193）を UTF-16 コード単位（charCodeAt）で計算するため、UTF-8 バイト列ベースとは非 ASCII 文字で値が異なる。
function getNoticeReadKey(notice: { id: string; message: string }): string {
    let hash = 0x811c9dc5;
    for (let i = 0; i < notice.message.length; i++) {
        hash ^= notice.message.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return `${notice.id}:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function App() {
    useAppInitialization();
    useStorageWatcher();
    const [theme, setTheme] = useState(getInitialTheme);
    const [panel, setPanel] = useState<Panel>(() =>
        isAboutShown() ? null : 'about',
    );
    const [mobileMemoOpen, setMobileMemoOpen] = useState(false);
    const [readNoticeIds, setReadNoticeIds] = useState<Set<string>>(() =>
        loadReadNoticeIds(),
    );
    const { toastMessage, showToast } = useToast();
    const dataWarnings = useStore((s) => s.dataWarnings);
    const urlWarnings = useStore((s) => s.selectionUrlWarnings);
    const close = () => {
        if (panel === 'about') saveAboutShown();
        setPanel(null);
    };
    const dark = theme === 'dark';
    const themeLabel = dark
        ? 'ライトモードに切り替え'
        : 'ダークモードに切り替え';
    const hasUnreadNotices = notices.notices.some(
        (n) => !readNoticeIds.has(getNoticeReadKey(n)),
    );

    useLayoutEffect(() => {
        document.documentElement.classList.toggle('dark', dark);
    }, [dark]);

    useEffect(() => {
        const handleStorage = (event: StorageEvent) => {
            // Web Storage API 仕様では、window.localStorage へのアクセス自体が SecurityError をスローする場合がある
            try {
                if (event.storageArea !== window.localStorage) return;
            } catch {
                return;
            }
            // Web Storage API 仕様では、storage.clear() 実行時の event.key は null になる
            if (event.key === null || event.key === STORAGE_KEYS.THEME) {
                setTheme(getInitialTheme());
            }
            if (
                event.key === null ||
                event.key === STORAGE_KEYS.READ_NOTICE_IDS
            ) {
                setReadNoticeIds(loadReadNoticeIds());
            }
        };
        window.addEventListener('storage', handleStorage);
        return () => window.removeEventListener('storage', handleStorage);
    }, []);

    useEffect(() => {
        let mql: MediaQueryList;
        try {
            mql = window.matchMedia('(prefers-color-scheme: dark)');
        } catch {
            return;
        }
        const handleChange = (event: MediaQueryListEvent) => {
            if (!hasStoredTheme()) {
                setTheme(event.matches ? 'dark' : 'light');
            }
        };
        mql.addEventListener('change', handleChange);
        return () => mql.removeEventListener('change', handleChange);
    }, []);

    // MemoModal は <dialog>.showModal() のトップレイヤーに描画され CSS の @media (max-width: 1000px) では隠せないため、
    // PC 幅へ広がったときに MemoDock と重なって残らないよう閉じる（ブレークポイントは src/index.css と一致させる）。
    useEffect(() => {
        if (!mobileMemoOpen) return;
        let mql: MediaQueryList;
        try {
            mql = window.matchMedia('(max-width: 1000px)');
        } catch {
            return;
        }
        // MediaQueryList の change イベントは境界をまたいだときのみ発火するため、実行時点で既に範囲外の場合もここで閉じる
        if (!mql.matches) {
            setMobileMemoOpen(false);
            return;
        }
        const handleChange = (event: MediaQueryListEvent) => {
            if (!event.matches) setMobileMemoOpen(false);
        };
        mql.addEventListener('change', handleChange);
        return () => mql.removeEventListener('change', handleChange);
    }, [mobileMemoOpen]);

    const openNotices = () => {
        const next = new Set(notices.notices.map(getNoticeReadKey));
        setReadNoticeIds(next);
        saveReadNoticeIds(next);
        setPanel('notices');
    };

    return (
        <>
            <header className="site-header">
                <div className="frame bar">
                    <div className="brand">
                        <h1>{APP_META.NAME}</h1>
                    </div>
                    <nav aria-label="アプリメニュー">
                        <button
                            className="manage"
                            onClick={() => setPanel('data')}
                            aria-label="データ管理"
                            title="自作の任務・装備・カテゴリを管理"
                        >
                            <Database />
                            <span>データ管理</span>
                        </button>
                        <button
                            className="icon-button"
                            onClick={openNotices}
                            title="お知らせ"
                            aria-label={
                                hasUnreadNotices
                                    ? 'お知らせ（未読あり）'
                                    : 'お知らせ'
                            }
                        >
                            <Bell />
                            {hasUnreadNotices && <i className="notice-dot" />}
                        </button>
                        <button
                            className="icon-button"
                            onClick={() => setPanel('about')}
                            title="使い方・アプリ情報"
                            aria-label="使い方・アプリ情報"
                        >
                            <CircleHelp />
                        </button>
                        <button
                            className="icon-button"
                            title={themeLabel}
                            aria-label={themeLabel}
                            onClick={() => {
                                const next = dark ? 'light' : 'dark';
                                applyTheme(next);
                                setTheme(next);
                            }}
                        >
                            {dark ? <Sun /> : <Moon />}
                        </button>
                    </nav>
                </div>
            </header>
            <main className="frame">
                <Warnings messages={[...dataWarnings, ...urlWarnings]} />
                <div className="workspace">
                    <MissionList notify={showToast} />
                    <ScrapPlan
                        notify={showToast}
                        onOpenMemo={() => setMobileMemoOpen(true)}
                    />
                </div>
            </main>
            <MemoDock notify={showToast} />
            {mobileMemoOpen && (
                <MemoModal close={() => setMobileMemoOpen(false)} />
            )}
            {panel === 'data' && <DataManager close={close} />}
            {panel === 'notices' && (
                <Modal title="お知らせ" close={close}>
                    {notices.notices.map((n) => (
                        <p key={n.id} className="notice">
                            {n.message}
                        </p>
                    ))}
                </Modal>
            )}
            {panel === 'about' && (
                <Modal title="使い方・アプリ情報" close={close}>
                    <div className="guide">
                        <h3>基本の使い方</h3>
                        <ol className="list-decimal pl-5 space-y-2">
                            <li>
                                任務一覧から任務を選ぶと「選択中の任務」へ追加され、「廃棄リスト」に必要な廃棄数が計算されます。
                            </li>
                            <li>
                                「選択中の任務」の旗アイコンからベース任務を設定すると、他の選択中任務の廃棄でどこまで達成できるかを確認できます。
                            </li>
                            <li>
                                任務を選択した状態で「同時に廃棄できる任務」を開くと、重複して消化できる候補を確認できます。「クリア済み」にした任務は候補に表示されません。
                            </li>
                            <li>
                                「廃棄リスト」の下にある「選択状態をコピー」で共有用
                                URL を、「計算結果をコピー」で JSON
                                形式の結果をコピーできます。自作した任務や装備は、同じブラウザでないと復元できません。
                            </li>
                            <li>
                                画面下部の「メモ」から複数のメモを作成し、実際の廃棄数と任務ごとの進捗バーを記録できます。
                            </li>
                        </ol>
                        <p className="muted">
                            ※
                            ウィークリー任務「資源の再利用」など、廃棄数の上限がない任務は対象外です。
                        </p>
                        <h3>{APP_META.NAME}</h3>
                        <p className="tabular-nums">
                            マスタデータ更新日: {metadata.updatedAt}
                        </p>
                        <p>
                            データの処理と保存はブラウザ内で完結し、外部へ送信しません。選択状態と絞り込みはタブごとに保持され、自作データ・クリア状況・メモは同一ブラウザ内で共有されます。
                        </p>
                        <p className="guide-warning">
                            シークレットモード（プライベートブラウジング）ではブラウザを閉じるとデータが消失します。通常モードでの利用を推奨します。
                        </p>
                        <h3>免責事項</h3>
                        <p className="muted">
                            本アプリの使用によって生じたいかなる損害に対しても、開発者は一切の責任を負いません。本アプリは「現状のまま（AS
                            IS）」提供され、いかなる保証も伴いません。
                        </p>
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                            <span className="muted tabular-nums">
                                v{__APP_VERSION__}
                            </span>
                            <span className="muted">MIT License</span>
                            <a
                                href={import.meta.env.BASE_URL + 'llms.txt'}
                                target="_blank"
                                rel="noreferrer"
                            >
                                llms.txt
                            </a>
                            <a
                                href={APP_META.REPOSITORY_URL}
                                target="_blank"
                                rel="noreferrer"
                            >
                                GitHub リポジトリ
                            </a>
                        </div>
                    </div>
                </Modal>
            )}
            <div
                className="toast-region"
                role="status"
                aria-live="polite"
                aria-atomic="true"
            >
                {toastMessage && <div className="toast">{toastMessage}</div>}
            </div>
        </>
    );
}

export default App;
