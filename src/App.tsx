import { useLayoutEffect, useState } from 'react';
import { Bell, CircleHelp, Database, Moon, Sun } from 'lucide-react';
import { applyTheme, getInitialTheme } from './browser';
import { useAppInitialization, useStorageWatcher, useToast } from './hooks';
import { APP_META } from './schema';
import { useStore } from './store';
import { loadReadNoticeIds, saveReadNoticeIds } from './store/storage';
import notices from './data/notices.json';
import metadata from './data/masterDataMetadata.json';
import { Modal, Warnings } from './components/Common';
import { MissionList } from './components/MissionList';
import { ScrapPlan } from './components/ScrapPlan';
import { DataManager } from './components/DataManager';

type Panel = 'data' | 'notices' | 'about' | null;

export function App() {
    useAppInitialization();
    useStorageWatcher();
    const [theme, setTheme] = useState(getInitialTheme);
    const [panel, setPanel] = useState<Panel>(null);
    const [readNoticeIds, setReadNoticeIds] = useState<Set<string>>(() =>
        loadReadNoticeIds(),
    );
    const { toastMessage, showToast } = useToast();
    const dataWarnings = useStore((s) => s.dataWarnings);
    const urlWarnings = useStore((s) => s.selectionUrlWarnings);
    const close = () => setPanel(null);
    const dark = theme === 'dark';
    const themeLabel = dark
        ? 'ライトモードに切り替え'
        : 'ダークモードに切り替え';
    const hasUnreadNotices = notices.notices.some(
        (n) => !readNoticeIds.has(n.id),
    );

    useLayoutEffect(() => {
        document.documentElement.classList.toggle('dark', dark);
    }, [dark]);

    const openNotices = () => {
        const allIds = notices.notices.map((n) => n.id);
        const next = new Set([...readNoticeIds, ...allIds]);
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
                    <ScrapPlan notify={showToast} />
                </div>
            </main>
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
                                任務を最大 8
                                件選ぶと、重複を除いた最小の廃棄数が計算されます。「種別不問」は該当カテゴリのどの装備でも構いません。
                            </li>
                            <li>
                                選択済みの任務にある旗ボタンで 1
                                件をベース任務に設定すると、他任務の廃棄でどれだけ達成できるか比較できます。
                            </li>
                            <li>
                                任務行右端のボタンでクリア状況を記録できます。クリア済みの任務も選択できます。
                            </li>
                        </ol>
                        <h3>{APP_META.NAME}</h3>
                        <p className="tabular-nums">
                            バージョン {__APP_VERSION__} / マスタ更新日{' '}
                            {metadata.updatedAt}
                        </p>
                        <p>
                            データの処理と保存はブラウザ内で完結し、外部へ送信しません。選択状態と絞り込みはタブごとに保持され、自作データとクリア状況は同一ブラウザ内で共有されます。
                        </p>
                        <p>
                            選択状態の URL には任務の ID
                            が含まれます。自作任務は同じ ID
                            のデータがある環境でのみ復元できます。
                        </p>
                        <div className="flex gap-5">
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
            {toastMessage && (
                <div className="toast" role="status">
                    {toastMessage}
                </div>
            )}
        </>
    );
}

export default App;
