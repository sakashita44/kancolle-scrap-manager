import { useEffect, useRef } from 'react';
import {
    Anchor,
    Settings,
    AlertTriangle,
    Info,
    ExternalLink,
} from 'lucide-react';
import { APP_META } from '../schema';
import { useToggle } from '../hooks';
import { getAppBaseUrl } from '../browser';

interface HeaderProps {
    onAboutOpen: () => void;
    onDataReset: () => void;
}

export default function Header({ onAboutOpen, onDataReset }: HeaderProps) {
    const [isMenuOpen, { toggle, setFalse: closeMenu }] = useToggle(false);
    const menuRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!isMenuOpen) return;

        const handleClickOutside = (event: MouseEvent) => {
            if (
                menuRef.current &&
                !menuRef.current.contains(event.target as Node) &&
                buttonRef.current &&
                !buttonRef.current.contains(event.target as Node)
            ) {
                closeMenu();
            }
        };

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                // キャプチャフェーズで処理済み印を付け、背面のドロワー側 Escape リスナーと同時に閉じるのを防ぐ
                event.preventDefault();
                closeMenu();
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEscape, true);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape, true);
        };
    }, [isMenuOpen, closeMenu]);

    const handleMenuItemClick = (action: () => void) => {
        closeMenu();
        action();
    };

    const handleGitHubClick = () => {
        window.open(APP_META.REPOSITORY_URL, '_blank', 'noopener,noreferrer');
    };

    const handleLlmsTxtClick = () => {
        const llmsTxtUrl = new URL('llms.txt', getAppBaseUrl()).toString();
        window.open(llmsTxtUrl, '_blank', 'noopener,noreferrer');
    };

    return (
        <header className="bg-slate-800 text-white shadow-md p-4">
            <div className="max-w-3xl mx-auto flex justify-between items-center">
                <div className="flex items-center gap-2">
                    <Anchor className="w-6 h-6 text-teal-400" />
                    <h1 className="font-bold text-lg">{APP_META.SHORT_NAME}</h1>
                </div>
                <div className="relative">
                    <button
                        type="button"
                        ref={buttonRef}
                        onClick={toggle}
                        className="p-2 rounded-full hover:bg-slate-700 transition-colors"
                        title="設定・データ管理"
                    >
                        <Settings className="w-5 h-5" />
                    </button>
                    {isMenuOpen && (
                        <div
                            ref={menuRef}
                            className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 shadow-lg rounded-lg overflow-hidden z-50"
                        >
                            <div className="py-1">
                                <button
                                    type="button"
                                    onClick={() =>
                                        handleMenuItemClick(onDataReset)
                                    }
                                    className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                                >
                                    <AlertTriangle className="w-4 h-4" />
                                    データを初期化（全削除）
                                </button>
                            </div>
                            <div className="border-t border-slate-200" />
                            <div className="py-1">
                                <button
                                    type="button"
                                    onClick={() =>
                                        handleMenuItemClick(onAboutOpen)
                                    }
                                    className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                >
                                    <Info className="w-4 h-4" />
                                    About
                                </button>
                            </div>
                            <div className="border-t border-slate-200" />
                            <div className="py-1">
                                <button
                                    type="button"
                                    onClick={() =>
                                        handleMenuItemClick(handleLlmsTxtClick)
                                    }
                                    className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                >
                                    <ExternalLink className="w-4 h-4" />
                                    AI向けデータ (llms.txt)
                                </button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        handleMenuItemClick(handleGitHubClick)
                                    }
                                    className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                >
                                    <ExternalLink className="w-4 h-4" />
                                    GitHub
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}
