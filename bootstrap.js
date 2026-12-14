// Before we wake up the interface, the Solana libraries need a browser-compatible Buffer. If
// startup fails, keep the public page available rather than pretending the wallet tools work.

import { Buffer } from 'buffer';
// Initialize the Node-compatible global before evaluating any Solana/SPL dependency.
globalThis.Buffer = Buffer;
const status = document.getElementById('ig-startup');
async function start() {
  try {
    await import('./app.js');
    document.documentElement.dataset.igApp = 'ready';
    if (status) status.hidden = true;
    window.dispatchEvent(new Event('ig-app-ready'));
  } catch (error) {
    document.documentElement.dataset.igApp = 'failed';
    console.error('iNGRAiVE application initialization failed:', error);
    if (status) {
      status.hidden = false;
      status.textContent =
        'Transaction tools failed to start. Refresh to retry. Public network data remains available.';
      status.style.color = '#f6d18c';
    }
  }
}
start();
