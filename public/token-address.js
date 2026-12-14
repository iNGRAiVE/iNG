// Make the published token address easy to copy without requiring wallet access. A clipboard
// failure should leave the address selectable.

(() => {
  const b = document.getElementById('ig-token-copy'),
    c = document.getElementById('ig-token-address'),
    s = document.getElementById('ig-token-feedback');
  if (!b || !c || !s) return;
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(c.textContent.trim());
      b.textContent = 'COPIED';
      s.textContent = 'Address copied.';
      setTimeout(() => {
        b.textContent = 'COPY CA';
        s.textContent = '';
      }, 2500);
    } catch {
      const r = document.createRange();
      r.selectNodeContents(c);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      s.textContent = 'Address selected. Copy manually.';
    }
  });
})();
