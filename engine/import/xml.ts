/* A small XML reader: enough for MusicXML, works the same in Node and in the browser. */
export interface XNode { n: string; a: Record<string, string>; c: XNode[]; t: string }
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const dec = (s: string) => s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m));
export function parseXml(src: string): XNode {
  const root: XNode = { n: '#', a: {}, c: [], t: '' }, stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.t += m[1];
    else if (m[2]) { if (stack.length > 1) stack.pop(); }
    else if (m[3]) {
      const node: XNode = { n: m[3], a: {}, c: [], t: '' };
      for (const q of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.a[q[1]] = dec(q[2] ?? q[3]);
      top.c.push(node); if (!m[5]) stack.push(node);
    } else if (m[6] && m[6].trim()) top.t += dec(m[6]);
  }
  return root;
}
export const kid = (x: XNode | null | undefined, n: string): XNode | null => (x ? x.c.find((q) => q.n === n) || null : null);
export const kids = (x: XNode | null | undefined, n: string): XNode[] => (x ? x.c.filter((q) => q.n === n) : []);
export const text = (x: XNode | null | undefined, n: string): string => (kid(x, n)?.t || '').trim();
export const path = (x: XNode | null, ...p: string[]): XNode | null => p.reduce<XNode | null>((a, n) => kid(a, n), x);
