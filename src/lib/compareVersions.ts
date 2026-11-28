// Compares dotted version strings part-by-part as numbers, so "1.1.10" is
// correctly newer than "1.1.9" (a plain string compare would get that wrong).
// Returns positive if a > b, negative if a < b, 0 if equal.
//
// Older builds were numbered "1.<build>" (e.g. 1.103). Versions are now
// "1.<build / 100>.<build % 100>" (build 103 = 1.1.3), so a two-part version
// is read as that older style and converted -- 1.103 equals 1.1.3 -- which
// keeps old and new release tags comparable.
function parts(v: string): number[] {
  const p = v.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  if (p.length === 2) return [p[0], Math.floor(p[1] / 100), p[1] % 100]
  return p
}

export function compareVersions(a: string, b: string): number {
  const partsA = parts(a)
  const partsB = parts(b)
  const len = Math.max(partsA.length, partsB.length)
  for (let i = 0; i < len; i++) {
    const diff = (partsA[i] || 0) - (partsB[i] || 0)
    if (diff !== 0) return diff
  }
  return 0
}
