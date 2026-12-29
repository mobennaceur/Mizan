/* Two copies of one record, changed on two devices since they last agreed: what becomes of them. Every field that only one of them changed keeps that change; where both changed the same,
   the newer stands. Notes that were rewritten on both devices are never thrown away: the older text stays beside the newer as a piece of its own. */
import type { Kind } from '../../shared/cloud.ts';
export interface Sides { /** when each was changed, on the clock of the service */ mine: number; theirs: number; /** what the two last agreed on, in short */ base?: any }
export interface Merged { rec: any; /** the result is not what the service has: it has to be told */ send: boolean; /** what could not stand in the same record */ more: any[] }
/** A short mark of the notes, whatever the piece is called: enough to see that they are others. */
export const textMark = (t: string): string => { const s = t.replace(/^title:.*\n?/im, ''); let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 13); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
/** The same for two objects whatever the order of their fields; what is empty does not count. */
export const flatOf = (v: any): string => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).filter((k) => x[k] !== undefined && x[k] !== null).sort().map((k) => [k, x[k]])) : x)) ?? '';
/** What is set for one phone and says nothing on another. */
export const HERE = ['lag', 'handCheck', 'staff', 'server'] as const;
/** The notes, and what was found out about them, go together. */
const NOTES = ['text', 'map', 'doubts', 'noTempo', 'keyHint', 'keySeen', 'order', 'fresh', 'zones', 'cuts', 'look'], BESIDE = new Set([...NOTES, 'id', 'upd', 'x']), bare = ({ upd: _u, look: _l, ...r }: any) => flatOf(r), isDict = (v: any) => !!v && typeof v === 'object' && !Array.isArray(v);
const titled = (text: string, title: string) => (/^title:/im.test(text) ? text.replace(/^title:.*$/im, () => 'title: ' + title) : text), THREE = new Set(['settings', 'goals', 'lists']);
/** What is remembered of a record to tell later which device changed what. */
export const baseOf = (c: Kind, r: any): any => (c === 'pieces' ? Object.fromEntries([...Object.keys(r).filter((k) => !BESIDE.has(k) && r[k] !== undefined && k !== 'miss').map((k) => [k, r[k]]), ['x', textMark(r.text || '')]]) : c === 'kv' && THREE.has(r.id) ? { v: r.id === 'settings' ? Object.fromEntries(Object.entries(r.v || {}).filter(([k]) => !(HERE as readonly string[]).includes(k))) : r.v } : undefined);
/** One field. first: the value it has when nobody has touched it. */
function field(mine: any, theirs: any, newer: boolean, base: any, known: boolean, first: any): any { const m = flatOf(mine), t = flatOf(theirs); if (m === t) return mine; if (known) { const b = flatOf(base); if (m === b) return theirs; if (t === b) return mine; if (isDict(mine) && isDict(theirs) && (base === undefined || isDict(base))) return dict(mine, theirs, newer, base || {}, true, {}); } else if (first !== undefined) { const d = flatOf(first); if (m === d) return theirs; if (t === d) return mine; if (isDict(mine) && isDict(theirs)) return newer ? { ...theirs, ...mine } : { ...mine, ...theirs }; } return newer ? mine : theirs; }
function dict(mine: any, theirs: any, newer: boolean, base: any, known: boolean, first: any): any { const o: any = {}; for (const k of new Set([...Object.keys(theirs || {}), ...Object.keys(mine || {})])) { const v = field(mine?.[k], theirs?.[k], newer, base?.[k], known, first?.[k]); if (v !== undefined) o[k] = v; } return o; }
const union = (a: any[], b: any[], key: (x: any) => string, n: number) => { const m = new Map<string, any>(); for (const x of [...a, ...b]) m.set(key(x), x); return [...m.values()].sort((x, y) => (x?.ts || 0) - (y?.ts || 0)).slice(-n); };
/** Lists of things with a name of their own: what one device added stays, what one of them took away goes. */
function byId(mine: any[], theirs: any[], newer: boolean, base: any[] | undefined): any[] { const B = new Map((base || []).map((x) => [x?.id, x])), M = new Map(mine.map((x) => [x?.id, x])), T = new Map(theirs.map((x) => [x?.id, x])), out: any[] = []; for (const x of newer ? [...mine, ...theirs] : [...theirs, ...mine]) { const id = x?.id; if (out.some((o) => o.id === id)) continue; const m = M.get(id), t = T.get(id); if (m && t) out.push(field(m, t, newer, B.get(id), B.has(id), undefined)); else if (!B.has(id) || flatOf(m || t) !== flatOf(B.get(id))) out.push(m || t); } return out; }

export function merge(c: Kind, mine: any, theirs: any, s: Sides, first: any = {}): Merged {
  const mineNewer = s.mine > s.theirs, newer = mineNewer ? mine : theirs, older = mineNewer ? theirs : mine, more: any[] = [], B = s.base; let rec: any = { ...newer };
  if (c === 'pieces' && typeof mine.text === 'string' && typeof theirs.text === 'string') {
    const part = (r: any) => Object.fromEntries(Object.keys(r).filter((k) => !BESIDE.has(k)).map((k) => [k, r[k]])), mm = textMark(mine.text), tm = textMark(theirs.text), a = mm !== tm && mm !== B?.x, b = mm !== tm && tm !== B?.x, notes = a === b ? newer : a ? mine : theirs; rec = B ? dict(part(mine), part(theirs), mineNewer, B, true, {}) : part(newer); rec.id = mine.id;
    for (const k of NOTES) if (notes[k] !== undefined) rec[k] = notes[k]; if (rec.title) rec.text = titled(rec.text, rec.title); if (a && b) { const title = (older.title || '') + ' (نسخة الجهاز الآخر)'; more.push({ ...older, title, text: titled(older.text, title) }); }
  } else if (c === 'sessions') rec = { ...newer, sec: Math.max(mine.sec || 0, theirs.sec || 0) };
  else if (c === 'kv') {
    const M = mine.v, T = theirs.v, id = newer.id; let v = newer.v;
    if (id === 'settings') v = dict(M, T, mineNewer, B?.v, !!B, first); else if (Array.isArray(M) && Array.isArray(T)) { const O = older.v, N = newer.v; if (id === 'ear') v = union(O, N, flatOf, 240); else if (id === 'quiz') v = union(O, N, flatOf, 600); else if (id === 'chat') v = union(O, N, (x) => x.ts + x.role + x.text, 80); else if (id === 'goals' || id === 'lists') v = byId(M, T, mineNewer, Array.isArray(B?.v) ? B.v : undefined); } else if (v === null || v === undefined) v = older.v; rec = { ...newer, v };
  }
  const send = bare(rec) !== bare(theirs); rec.upd = send ? Math.max(mine.upd || 0, theirs.upd || 0) : theirs.upd || 0; return { rec, send, more };
}
