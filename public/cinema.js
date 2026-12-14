// Four chapters tell the story of a memory: preserve, verify, reconstruct and create. The
// visual layer must respect reduced-motion preferences.

(function () {
  const chapters = [
    [
      '01 / ENGRAVE',
      'BYTES → LINKED TRANSACTIONS',
      'CHAPTER 01 / PRESERVE',
      'The memory enters the chain.',
      'Choose a file or write text. iNGRAiVE splits the original data into linked transactions and records a manifest that identifies the engraving.',
      'SPL MEMO / 240-BYTE CHUNKS / 4 KiB LIMIT',
      'OPEN ENGRAVE ↗',
      '#engrave',
    ],
    [
      '02 / VERIFY',
      'DATA → SHA-256 → MATCH',
      'CHAPTER 02 / VERIFY',
      'Trust the fingerprint, not the host.',
      'The manifest contains a SHA-256 fingerprint. Verify the finalized transactions, sequence and byte length before trusting the recovered data.',
      'SHA-256 / FINALIZED TRANSACTIONS / PUBLIC VERIFICATION',
      'OPEN EXPLORER ↗',
      '#explorer',
    ],
    [
      '03 / RECONSTRUCT',
      'CHUNKS → ORIGINAL BYTES',
      'CHAPTER 03 / RECONSTRUCT',
      'Fragments become whole again.',
      'Follow the linked transaction history to reconstruct the original bytes. Archival RPC availability determines whether the historical transactions can be retrieved.',
      'MANIFEST SIGNATURE / ARCHIVAL RPC / VERIFIED DOWNLOAD',
      'RECOVER AN ENGRAVING ↗',
      '#explorer',
    ],
    [
      '04 / CREATE',
      'MEMORY → TOKEN-2022 ASSET',
      'CHAPTER 04 / CREATE',
      'Give the memory an on-chain identity.',
      'Create a one-unit digital asset or fixed-supply token linked to an engraving. You authorize every write through your own wallet. Creation does not establish a trading market.',
      'TOKEN-2022 / FIXED SUPPLY / WALLET-SIGNED',
      'CREATE AN ASSET ↗',
      '#nft',
    ],
  ];
  const $ = (id) => document.getElementById(id);
  document.querySelectorAll('[data-chapter]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.chapter),
        c = chapters[i];
      if (!c) return;
      document.querySelectorAll('[data-chapter]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      $('cin-stage').dataset.scene = String(i);
      [
        'cin-scene-code',
        'cin-scene-caption',
        'cin-step',
        'cin-chapter-title',
        'cin-chapter-text',
        'cin-chapter-tech',
        'cin-chapter-link',
      ].forEach((id, j) => ($(id).textContent = c[j]));
      $('cin-chapter-link').href = c[7];
    }),
  );
  document
    .querySelectorAll('[data-scroll]')
    .forEach((b) =>
      b.addEventListener('click', () =>
        $(b.dataset.scroll)?.scrollIntoView({
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
          block: 'start',
        }),
      ),
    );
  const motion = $('cin-motion');
  let paused = false;
  try {
    paused = sessionStorage.getItem('ig-motion-off') === '1';
  } catch (e) {}
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) paused = true;
  function setMotion() {
    document.body.classList.toggle('ig-motion-off', paused);
    motion.setAttribute('aria-pressed', String(paused));
    motion.textContent = paused ? '▷ RESUME MOTION' : 'Ⅱ PAUSE MOTION';
  }
  setMotion();
  motion.addEventListener('click', () => {
    paused = !paused;
    try {
      sessionStorage.setItem('ig-motion-off', paused ? '1' : '0');
    } catch (e) {}
    setMotion();
  });
  window.addEventListener('hashchange', () => window.scrollTo({ top: 0, behavior: 'instant' }));
})();
