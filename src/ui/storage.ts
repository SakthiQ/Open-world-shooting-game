import { load, save, type Saved } from '../rules/save';
import type { World } from '../rules/world';

const key = 'wilderness-trail-hunt';

/** The hunt, and which way you were looking. */
interface Kept { hunt: Saved; look: { yaw: number; pitch: number } }

/** Keeps the hunt in this browser. False when the browser will not allow it, or has no room. */
export function keep(world: World, { yaw, pitch }: Kept['look']): boolean {
  try {
    localStorage.setItem(key, JSON.stringify({ hunt: save(world), look: { yaw, pitch } } satisfies Kept));
    return true;
  } catch { return false; }
}

/** The hunt from last time, if there is one that still works. */
export function lastTime(): { world: World; look: Kept['look'] } | 'damaged' | undefined {
  let text: string | null = null;
  try {
    text = localStorage.getItem(key);
    if (!text) return undefined;
    const { hunt, look } = JSON.parse(text) as Kept;
    return { world: load(hunt), look };
  } catch {
    // Put aside rather than thrown away, in case it can be rescued.
    try { if (text) { localStorage.setItem(`${key}-damaged`, text); localStorage.removeItem(key); } } catch { /* Nothing more to do. */ }
    return text ? 'damaged' : undefined;
  }
}
