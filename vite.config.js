// Keep the two interfaces in a single Vite build. The build also connects the shared project
// links and production websocket configuration.

import { defineConfig } from 'vite';
import { resolve } from 'node:path';
const social =
  '<a href="https://x.com/ingraive?s=11" target="_blank" rel="noopener noreferrer" aria-label="iNGRAiVE on X (opens in a new tab)">𝕏 <span style="font-size:.85em">@ingraive</span></a>';
const ca = '9oCkeMpqiHdaJDuqeoNGvcDy4H9P1YNJEARyL2ybaiVE';
const token =
  '<section class="ig-token-banner" aria-label="iNGRAiVE token address"><div class="ig-token-content"><span class="ig-token-label">iNGRAiVE TOKEN / SOLANA MAINNET</span><code id="ig-token-address">' +
  ca +
  '</code></div><div class="ig-token-actions"><button type="button" id="ig-token-copy" aria-label="Copy token address">COPY CA</button><a href="https://explorer.solana.com/address/' +
  ca +
  '" target="_blank" rel="noopener noreferrer">EXPLORER ↗</a></div><span id="ig-token-feedback" role="status" aria-live="polite"></span></section>';
export default defineConfig({
  define: { global: 'globalThis' },
  resolve: { alias: { buffer: 'buffer/' } },
  build: {
    target: 'es2022',
    rollupOptions: { input: { main: resolve('index.html'), studio: resolve('studio.html'), network: resolve('network.html'), forge: resolve('forge.html'), echo: resolve('echo.html'), nexus: resolve('nexus.html'), roam: resolve('roam.html'), artifact: resolve('artifact.html'), genesis: resolve('genesis.html'), aegis: resolve('aegis.html'), protocol: resolve('protocol.html'), terminal: resolve('terminal.html'), sentinel: resolve('sentinel.html'), oracle: resolve('oracle.html'), mnemosyne: resolve('mnemosyne.html'), developers: resolve('developers.html'), zeroWorld: resolve('zero-world.html'), afterlife: resolve('afterlife.html'), aletheia: resolve('aletheia.html'), origin: resolve('origin.html'), sovereign: resolve('sovereign.html'), recall: resolve('recall.html'), economy: resolve('economy.html') } },
  },
  plugins: [
    {
      name: 'production-websocket-endpoint',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/app.js') && !id.includes('/node_modules/'))
          return code.replace(
            /new Connection\(([^\n]*?)\{\s*commitment:/,
            'new Connection($1{wsEndpoint:"wss://api.mainnet-beta.solana.com/",commitment:',
          );
        if (id.includes('/node_modules/rpc-websockets/'))
          return code
            .replaceAll('"ws://localhost:8080"', '"wss://api.mainnet-beta.solana.com/"')
            .replaceAll("'ws://localhost:8080'", "'wss://api.mainnet-beta.solana.com/'");
        return null;
      },
    },
    {
      name: 'studio-entry-and-social-and-token',
      transformIndexHtml(html, ctx) {
        if (['/developers.html','/zero-world.html','/afterlife.html','/aletheia.html','/origin.html','/sovereign.html','/recall.html','/economy.html'].includes(ctx.path)) return html;
        if (['/roam.html','/terminal.html','/protocol.html','/sentinel.html','/oracle.html','/mnemosyne.html'].includes(ctx.path)) return html;
        html = html
          .replace('</nav>', '<a href="/network.html">MEMORY NETWORK</a><a href="/forge.html">GHOST//FORGE</a><a href="/echo.html">ECHO_</a><a href="/nexus.html">NEXUS_</a><a href="/phantom.html">PHANTOM_</a><a href="/roam.html">ROAM_</a><a href="/artifact.html">ARTIFACT_</a><a href="/genesis.html">GENESIS_</a><a href="/aegis.html">QUANTUM AEGIS_</a><a href="/protocol.html">NEXUS V5_</a><a href="/terminal.html">TERMINAL_</a><a href="/sentinel.html">SENTINEL_</a><a href="/oracle.html">ORACLE_</a><a href="/mnemosyne.html">MNEMOSYNE_</a><a href="/developers.html">SDK / DEVELOPERS_</a><a href="/zero-world.html">ZERO WORLD_</a><a href="/afterlife.html">AFTERLIFE_</a><a href="/aletheia.html">ALETHEIA_</a><a href="/origin.html">ORIGIN_</a><a href="/sovereign.html">GHOST OS / SOVEREIGN_</a><a href="/recall.html">ARCHIVE ECONOMY_</a><a href="/economy.html">SOVEREIGN ECONOMY_</a>' + social + '</nav>')
          .replace(
            '</footer>',
            '<span style="display:inline-block;margin-inline:12px">' + social + '</span></footer>',
          )
          .replace(
            '</head>',
            '<link rel="stylesheet" href="/token-address.css"><script defer src="/token-address.js"></script></head>',
          )
          .replace('</header>', '</header>' + token);
        if (ctx.path !== '/index.html') return html;
        return html.replace(
          '</body>',
          '<a href="/studio.html" style="position:fixed;bottom:24px;right:24px;z-index:1000;padding:14px 20px;background:#b8f89b;color:#071007;font:700 12px monospace;text-decoration:none;border:1px solid #b8f89b;box-shadow:0 0 24px #60a84344">OPEN CORE V3 STUDIO ↗</a></body>',
        );
      },
    },
  ],
});
