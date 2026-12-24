import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { randomBytes } from 'crypto'
import { VitePWA } from 'vite-plugin-pwa'

// Nonce pour les styles injectés par Vite en développement (CSS importé et overlay d'erreur).
// Généré au démarrage du serveur de développement : une valeur par processus, pas par requête.
// Le build de production ne contient aucun style en ligne et n'en a pas besoin.
const devStyleNonce = randomBytes(16).toString('base64')

// Sonner (toasts) injecte son CSS dans des balises <style> sans nonce, au chargement du module.
// Hashes sha256 des deux contenus, relevés dans la console du navigateur (violations style-src) :
// - le CSS principal de sonner (__insertCSS dans sonner.js) ;
// - un second bloc injecté par sonner, sans source identifiée dans le cache de dépendances.
// Si sonner est mis à jour, relever à nouveau les violations style-src et mettre ces hashes à jour :
// une valeur périmée se voit dans la console du navigateur.
const SONNER_STYLE_HASHES = "'sha256-CIxDM5jnsGiKqXs2v7NKCY5MzdR9gu6TtiMJrDw29AY=' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='"

// En-têtes de sécurité. Le frontend ne charge que ses propres ressources (et l'API via le proxy /api).
// Aucun style en ligne n'est autorisé à part les deux exceptions ci-dessus (nonce dev, hash Sonner) ;
// framer-motion applique ses règles par CSSOM (insertRule), que la CSP ne bloque pas.
function buildSecurityHeaders(styleSrc: string): Record<string, string> {
    return {
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'same-origin',
        'Content-Security-Policy': [
            "default-src 'self'",
            // Vite (HMR, React Refresh) et l'application utilisent des scripts en ligne en développement
            // Seul script inline en développement : le préambule React Refresh injecté par @vitejs/plugin-react.
            // Si cette version du plugin change, recalculer le hash (sha256 du contenu du <script> servi par `/`).
            "script-src 'self' 'sha256-Z2/iFzh9VMlVkEOar1f/oSHWwQk3ve1qk/C2WdsC4Xk='",
            `style-src ${styleSrc}`,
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
}

const devSecurityHeaders = buildSecurityHeaders(`'self' 'nonce-${devStyleNonce}' ${SONNER_STYLE_HASHES}`)
const previewSecurityHeaders = buildSecurityHeaders(`'self' ${SONNER_STYLE_HASHES}`)

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
    html: {
        // Le nonce n'est injecté que dans les pages servies par le serveur de développement.
        cspNonce: command === 'serve' ? devStyleNonce : undefined,
    },
    preview: {
        headers: previewSecurityHeaders,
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
        headers: devSecurityHeaders,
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
}))
