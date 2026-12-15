// Centralized API configuration for Local Development & Hostinger Production
const envUrl = (import.meta.env.VITE_API_URL || '').trim();

const isBrowser = typeof window !== 'undefined';
const isLocalhost = isBrowser && (
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1' ||
  window.location.hostname === '::1'
);

export const BACKEND_URL = (
  (isBrowser && !isLocalhost)
    ? (envUrl && !envUrl.includes('localhost') && !envUrl.includes('127.0.0.1') ? envUrl : window.location.origin)
    : (envUrl || 'http://localhost:5000')
).replace(/\/+$/, '');

export const API_BASE = `${BACKEND_URL}/api`;

export const getKnownDepartments = () => {
  try {
    const raw = localStorage.getItem('vcas_departments_cache');
    if (raw !== null) {
      const cached = JSON.parse(raw);
      if (Array.isArray(cached)) {
        const map = new Map();
        cached.forEach(d => {
          const name = String(typeof d === 'string' ? d : d?.name || '').trim();
          if (!name) return;
          const key = name.toLowerCase().replace(/\s+/g, ' ');
          if (!map.has(key)) map.set(key, name);
        });
        return Array.from(map.values());
      }
    }
  } catch (_) {}
  return [];
};

export default API_BASE;

