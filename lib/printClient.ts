'use client';

export function printArea(el: HTMLElement | null, paper: 'A4' | 'A5' | 'thermal' = 'A4') {
  if (!el) return;
  el.classList.add('print-area');
  document.body.classList.add('printing');
  document.body.classList.add(`paper-${paper}`);
  const cleanup = () => {
    document.body.classList.remove('printing');
    document.body.classList.remove('paper-A4', 'paper-A5', 'paper-thermal');
    el.classList.remove('print-area');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 800);
  }, 120);
}
