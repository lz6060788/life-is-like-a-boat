export function randomFrom(seed: number) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let b = Math.imul(a ^ (a >>> 15), 1 | a)
    b = (b + Math.imul(b ^ (b >>> 7), 61 | b)) ^ b
    return ((b ^ (b >>> 14)) >>> 0) / 4294967296
  }
}

export function hash(x: number, y: number) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return (n ^ (n >>> 16)) >>> 0
}

export const clamp = (x: number, low = 0, high = 1) => Math.max(low, Math.min(high, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => t * t * (3 - 2 * t)
export const smooth = (a: number, b: number, v: number) => ease(clamp((v - a) / (b - a)))

export function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z)
  const u = ease(x - i), v = ease(z - j)
  return lerp(lerp(hash(i, j), hash(i + 1, j), u),
    lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) / 2147483648 - 1
}
