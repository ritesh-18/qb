import { useSyncExternalStore } from 'react';

// Desktop sidebar open/closed, shared app-wide and remembered between visits.
const KEY = 'qb-sidebar';
const listeners = new Set<() => void>();
let open = typeof localStorage === 'undefined' || localStorage.getItem(KEY) !== 'closed';

export function setSidebarOpen(v: boolean) {
  open = v;
  try {
    localStorage.setItem(KEY, v ? 'open' : 'closed');
  } catch {
    /* private mode */
  }
  listeners.forEach((l) => l());
}
export const toggleSidebar = () => setSidebarOpen(!open);

export function useSidebarOpen(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => open,
  );
}
