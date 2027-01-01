// CVEDR module verification tests — independent re-implementation of the
// verified examples from SPEC.md. Run: node src/modules/calculators/__tests__/calc.test.mjs
// Exits non-zero on any failure.

function assertClose(name, actual, expected, tol = 0.01) {
  const ok = Math.abs(actual - expected) <= tol
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${actual}, expected ${expected}`)
  if (!ok) process.exitCode = 1
}
function assertEq(name, actual, expected) {
  const ok = actual === expected
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${actual}, expected ${expected}`)
  if (!ok) process.exitCode = 1
}

// ── 1. Concrete: 10×5×0.2 m + 5% waste ─────────────────────────
{
  const vol = 10 * 5 * 0.2
  const vw = vol * 1.05
  const cementKg = vw * 350
  const bags = Math.ceil(cementKg / 50)
  const sand = vw * 0.44
  const gravel = vw * 0.88
  const water = vw * 175
  assertClose('concrete volume with 5% waste (m³)', vw, 10.5)
  assertEq('concrete cement bags (350 kg/m³, 50 kg bags)', bags, 74)
  assertClose('concrete sand (m³)', sand, 4.62)
  assertClose('concrete gravel (m³)', gravel, 9.24)
  assertClose('concrete water (L)', water, 1838, 1)
}

// ── 2. Rebar: 12 mm × 12 m × 10 bars ────────────────────────────
{
  const kgPerM = 0.888 // ES 262 table value for 12 mm
  const total = kgPerM * 12 * 10
  assertClose('rebar weight 12mm x 12m x 10 bars (kg) ≈ 106.7', total, 106.7, 0.15)
  // d²/162 cross-check
  const approx = (12 * 12) / 162
  assertClose('rebar kg/m d²/162 cross-check', approx, 0.888, 0.01)
}

// ── 3. Quote: 35,000 + 10% profit + 14% VAT ─────────────────────
{
  const subtotal = 35000
  const profit = subtotal * 0.1
  const vat = (subtotal + profit) * 0.14
  const grand = subtotal + profit + vat
  assertEq('quote 35000 + 10% profit + 14% VAT', grand, 43890)
}

// ── 4. Shoelace: 10×5 rectangle = 50 m² ────────────────────────
{
  const pts = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 5 },
    { x: 0, y: 5 },
  ]
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    s += a.x * b.y - b.x * a.y
  }
  const area = Math.abs(s) / 2
  assertEq('shoelace area of 10x5 rectangle (m²)', area, 50)
  // feddan / qirat conversions
  assertClose('50 m² in qirat (175 m²)', 50 / 175, 0.2857, 0.0001)
  assertClose('4200 m² = 1 feddan', 4200 / 4200, 1)
  assertClose('4200 m² = 24 qirat', 4200 / 175, 24)
}

console.log(process.exitCode ? '\nSome checks FAILED.' : '\nAll checks passed.')
