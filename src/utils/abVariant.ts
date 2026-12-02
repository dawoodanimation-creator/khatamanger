export type AbVariant = 'A' | 'B';

const AB_SESSION_KEY = 'khata-preview.dev_ab';

export function getAbVariant(): AbVariant {
  if (!import.meta.env.DEV) return 'A';
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const q = params.get('ab');
      if (q === 'A' || q === 'B') {
        sessionStorage.setItem(AB_SESSION_KEY, q);
        return q;
      }
      const stored = sessionStorage.getItem(AB_SESSION_KEY);
      if (stored === 'B') return 'B';
    }
  } catch {}
  return 'A';
}
