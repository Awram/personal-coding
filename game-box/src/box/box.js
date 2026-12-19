// Shared by every Game Box page: home link, offline support, persistent storage.

export const BASE = import.meta.env.BASE_URL;

/** Point every [data-home] link at the Game Box home screen. */
export function wireHomeLinks(root = document) {
  for (const a of root.querySelectorAll('a[data-home]')) a.href = BASE;
}

/** Register the service worker (production only) and ask the browser to keep our storage. */
export function setupApp() {
  wireHomeLinks();
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () =>
      navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE }).catch(() => {}),
    );
  }
}

/** localStorage that never throws (private mode, blocked storage). */
export const store = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage full or blocked */
    }
  },
};

export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
