/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { buildLlmsTxt } from './src/utils/aiContext';
import type {
    PersistedCategory,
    PersistedEquipment,
    PersistedMission,
    PersistedRequirementCategoryGroup,
} from './src/schema';

const DEFAULT_PUBLIC_ORIGIN = 'https://app.sk44.jp';

function readJsonFile<T>(relativePath: string): T {
    return JSON.parse(
        readFileSync(
            fileURLToPath(new URL(relativePath, import.meta.url)),
            'utf-8',
        ),
    ) as T;
}

// アプリバージョンは package.json を単一のソースとして注入する（手動管理による陳腐化を防ぐ）
const { version: appVersion } = readJsonFile<{ version: string }>(
    './package.json',
);

function generateLlmsTxtContent(
    publicOrigin: string,
    basePath: string,
): string {
    const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
    const siteUrl = new URL(normalizedBase, publicOrigin).toString();

    const categoriesData = readJsonFile<{ categories: PersistedCategory[] }>(
        './src/data/categories.json',
    );
    const groupsData = readJsonFile<{
        requirementCategoryGroups: PersistedRequirementCategoryGroup[];
    }>('./src/data/requirementCategoryGroups.json');
    const equipmentsData = readJsonFile<{ equipments: PersistedEquipment[] }>(
        './src/data/equipments.json',
    );
    const missionsData = readJsonFile<{ missions: PersistedMission[] }>(
        './src/data/missions.json',
    );
    const metadata = readJsonFile<{ updatedAt: string }>(
        './src/data/masterDataMetadata.json',
    );

    return buildLlmsTxt({
        siteUrl,
        updatedAt: metadata.updatedAt,
        categories: categoriesData.categories,
        requirementCategoryGroups: groupsData.requirementCategoryGroups,
        equipments: equipmentsData.equipments,
        missions: missionsData.missions,
    });
}

// generateBundle はビルド時のみ実行されるため、開発サーバーでも llms.txt を配信できるよう configureServer を併設する
function llmsTxtPlugin(publicOrigin: string, basePath: string): Plugin {
    const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
    const devRoutePath = `${normalizedBase}llms.txt`;

    return {
        name: 'generate-llms-txt',
        generateBundle() {
            this.emitFile({
                type: 'asset',
                fileName: 'llms.txt',
                source: generateLlmsTxtContent(publicOrigin, normalizedBase),
            });
        },
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                const requestPath = req.url?.split('?')[0];
                if (requestPath !== devRoutePath) {
                    next();
                    return;
                }
                const content = generateLlmsTxtContent(
                    publicOrigin,
                    normalizedBase,
                );
                res.statusCode = 200;
                res.setHeader('Content-Type', 'text/plain; charset=utf-8');
                res.end(content);
            });
        },
    };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const basePath = env.VITE_BASE_PATH || '/';
    // llms.txt 内の絶対 URL に用いる公開オリジンを変更する場合は VITE_PUBLIC_ORIGIN を設定
    const publicOrigin = env.VITE_PUBLIC_ORIGIN || DEFAULT_PUBLIC_ORIGIN;

    return {
        plugins: [react(), llmsTxtPlugin(publicOrigin, basePath)],
        define: {
            __APP_VERSION__: JSON.stringify(appVersion),
        },
        // サブディレクトリにデプロイする場合は VITE_BASE_PATH を設定
        base: basePath,
        server: {
            port: 3000,
            open: true,
        },
        build: {
            outDir: 'dist',
            sourcemap: false,
        },
        test: {
            globals: true,
        },
    };
});
