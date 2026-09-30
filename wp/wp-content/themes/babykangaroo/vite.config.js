import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

const root = dirname(fileURLToPath(import.meta.url));
const hotFile = resolve(root, 'vite.hot');

function wordpressDevelopment() {
    const cleanup = () => rmSync(hotFile, { force: true });

    return {
        name: 'babykangaroo-wordpress',
        configureServer(server) {
            server.httpServer?.once('listening', () => {
                writeFileSync(hotFile, `${server.config.server.origin}\n`, 'utf8');
            });
            server.httpServer?.once('close', cleanup);
            process.once('exit', cleanup);
        },
    };
}

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, root, 'BK_');
    const origin = new URL(env.BK_VITE_ORIGIN || 'http://localhost:5174');
    const certificate = env.BK_TLS_CERT;
    const key = env.BK_TLS_KEY;
    const https = origin.protocol === 'https:';

    if (https && (!certificate || !key)) {
        throw new Error('HTTPS Vite requires BK_TLS_CERT and BK_TLS_KEY in the local .env.');
    }

    return {
        base: './',
        plugins: [wordpressDevelopment()],
        server: {
            host: env.BK_VITE_BIND || '127.0.0.1',
            port: Number(origin.port || (https ? 443 : 80)),
            strictPort: true,
            origin: origin.origin,
            allowedHosts: [origin.hostname],
            cors: { origin: env.BK_WP_ORIGIN || 'https://wp.kangaroo.local' },
            https: https ? { cert: readFileSync(certificate), key: readFileSync(key) } : undefined,
        },
        build: {
            outDir: 'dist',
            manifest: 'manifest.json',
            emptyOutDir: true,
            rolldownOptions: { input: { admin: resolve(root, 'assets/js/admin.js') } },
        },
    };
});
