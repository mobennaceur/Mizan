// The two loops in which the sign reader spends its time, four numbers at a time.
// clang --target=wasm32 -O3 -msimd128 -nostdlib -Wl,--no-entry -Wl,--export=point -Wl,--export=depth -Wl,--export=__heap_base -Wl,--import-memory -o kernels.wasm kernels.c
#include <wasm_simd128.h>
typedef v128_t V;
#define LD wasm_v128_load
#define ST wasm_v128_store
#define ADD wasm_f32x4_add
#define MUL wasm_f32x4_mul
// w: input by output. y = relu(b + x w)
void point(const float *x, const float *w, const float *b, float *y, int n, int in, int out, int act) {
  const V z = wasm_f32x4_splat(0);
  for (int p = 0; p < n; p++, x += in, y += out) {
    int c = 0;
    for (; c + 16 <= out; c += 16) { V a0 = LD(b + c), a1 = LD(b + c + 4), a2 = LD(b + c + 8), a3 = LD(b + c + 12); const float *q = w + c; for (int e = 0; e < in; e++, q += out) { V v = wasm_v128_load32_splat(x + e); a0 = ADD(a0, MUL(v, LD(q))); a1 = ADD(a1, MUL(v, LD(q + 4))); a2 = ADD(a2, MUL(v, LD(q + 8))); a3 = ADD(a3, MUL(v, LD(q + 12))); } if (act) { a0 = wasm_f32x4_pmax(a0, z); a1 = wasm_f32x4_pmax(a1, z); a2 = wasm_f32x4_pmax(a2, z); a3 = wasm_f32x4_pmax(a3, z); } ST(y + c, a0); ST(y + c + 4, a1); ST(y + c + 8, a2); ST(y + c + 12, a3); }
    for (; c + 4 <= out; c += 4) { V a0 = LD(b + c); const float *q = w + c; for (int e = 0; e < in; e++, q += out) a0 = ADD(a0, MUL(wasm_v128_load32_splat(x + e), LD(q))); if (act) a0 = wasm_f32x4_pmax(a0, z); ST(y + c, a0); }
    for (; c < out; c++) { float a = b[c]; const float *q = w + c; for (int e = 0; e < in; e++, q += out) a += x[e] * *q; y[c] = act && a < 0 ? 0 : a; }
  }
}
// w: place in the window by channel. channels are a multiple of four
void depth(const float *x, int xh, int xw, int ch, const float *w, const float *b, float *y, int H, int W, int k, int s, int dil, int py, int px) {
  const V z = wasm_f32x4_splat(0);
  for (int r = 0; r < H; r++) for (int u = 0; u < W; u++, y += ch) {
    int v0 = 0, v1 = k, z0 = 0, z1 = k, Y = r * s - py, X = u * s - px; while (v0 < k && Y + v0 * dil < 0) v0++; while (v1 > v0 && Y + (v1 - 1) * dil >= xh) v1--; while (z0 < k && X + z0 * dil < 0) z0++; while (z1 > z0 && X + (z1 - 1) * dil >= xw) z1--;
    for (int c = 0; c < ch; c += 8) { V a0 = LD(b + c), a1 = LD(b + c + 4); for (int v = v0; v < v1; v++) { const float *q = x + ((Y + v * dil) * xw + X + z0 * dil) * ch + c, *m = w + (v * k + z0) * ch + c; for (int e = z0; e < z1; e++, q += dil * ch, m += ch) { a0 = ADD(a0, MUL(LD(q), LD(m))); a1 = ADD(a1, MUL(LD(q + 4), LD(m + 4))); } } ST(y + c, wasm_f32x4_pmax(a0, z)); ST(y + c + 4, wasm_f32x4_pmax(a1, z)); }
  }
}
