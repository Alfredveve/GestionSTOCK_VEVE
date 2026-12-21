import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { VitePWA } from 'vite-plugin-pwa'

// En-têtes de sécurité pour le serveur de développement et de prévisualisation.
// Le frontend ne charge que ses propres ressources (et l'API via le proxy /api).
const securityHeaders = {
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': [
        "default-src 'self'",
        // Vite (HMR, React Refresh) et l'application utilisent des scripts en ligne en développement
        // Seul script inline en développement : le préambule React Refresh injecté par @vitejs/plugin-react.
        // Si cette version du plugin change, recalculer le hash (sha256 du contenu du <script> servi par `/`).
        "script-src 'self' 'sha256-Z2/iFzh9VMlVkEOar1f/oSHWwQk3ve1qk/C2WdsC4Xk=' 'unsafe-eval'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self'",
        "font-src 'self'",
        "connect-src 'self'",
        "manifest-src 'self'",
        "worker-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
    ].join('; '),
}

// https://vite.dev/config/
export default defineConfig({
    preview: {
        headers: securityHeaders,
    },
    plugins: [
        react(),
        VitePWA({
            registerType: 'autoUpdate',
            manifest: false, // We use the manual one in public/ to resolve syntax errors exactly as reported
            workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg}']
            }
        })
    ],
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src")
        }
    },
    server: {
        headers: securityHeaders,
        proxy: {
            '/api': {
                target: 'http://127.0.0.1:8000',
                changeOrigin: true,
                configure: (proxy, options) => {
                    proxy.on('error', (err, req) => {
                        console.log('--- Vite Proxy Error ---');
                        console.log('Error Type:', (err as Error & { code?: string }).code);
                        console.log('Target:', options.target);
                        console.log('Request Path:', req.url);
                        console.log('------------------------');
                    });
                }
            },
            '/admin': {
                target: 'http://127.0.0.1:8000',
                changeOrigin: true
            },
            '/accounts': {
                target: 'http://127.0.0.1:8000',
                changeOrigin: true
            },
            '/static': {
                target: 'http://127.0.0.1:8000',
                changeOrigin: true
            },
            '/media': {
                target: 'http://127.0.0.1:8000',
                changeOrigin: true
            }
        }
    },

    define: {
        'process.env': {}
    }
})
