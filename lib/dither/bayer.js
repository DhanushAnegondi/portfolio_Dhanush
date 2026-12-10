// 4x4 Bayer threshold (DESIGN.md Character, Shared contract).
export const BAYER = Object.freeze([
  Object.freeze([0, 8, 2, 10]),
  Object.freeze([12, 4, 14, 6]),
  Object.freeze([3, 11, 1, 9]),
  Object.freeze([15, 7, 13, 5]),
]);

// T(x, y) = (B[y mod 4][x mod 4] + 0.5) / 16
export function threshold(x, y) {
  return (BAYER[y & 3][x & 3] + 0.5) / 16;
}

// A pixel of lightness k/16 draws paper when k/16 > T(x, y), else ink: exactly k paper pixels per 4x4 cell.
export function isPaper(k, x, y) {
  return k / 16 > threshold(x, y);
}
