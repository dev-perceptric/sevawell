/** The desktop app shows this as a system notification. A page has none, so it says it here, below the menus. */
export function notify(message, open) {
  document.querySelector('[data-demo-notice]')?.remove();
  const notice = Object.assign(document.createElement(open ? 'button' : 'p'), { textContent: message });
  notice.dataset.demoNotice = '';
  notice.setAttribute('role', 'status');
  notice.style.cssText = 'position:fixed;z-index:99;bottom:92px;right:16px;pointer-events:none;max-width:min(330px,calc(100vw - 32px));padding:14px 18px;border:0;border-radius:14px;background:var(--fg-1);color:var(--fg-inverse);font:inherit;font-size:14px;text-align:left;box-shadow:var(--shadow-lg)';
  if (open) {
    notice.style.cursor = 'pointer';
    notice.style.pointerEvents = 'auto';
    notice.onclick = () => { notice.remove(); open(); };
  }
  document.body.append(notice);
  setTimeout(() => notice.remove(), Math.max(7000, message.length * 70));
}
