// CVEDR calculators — 37 definitions. Pure compute functions only.
// Verified examples (SPEC.md): concrete 10×5×0.2 m + 5% waste = 10.5 m³,
// 74 bags cement (350 kg/m³, 50 kg bags), sand 4.62 m³, gravel 9.24 m³,
// water 1,838 L; rebar 12 mm × 12 m × 10 bars ≈ 106.7 kg (0.888 kg/m).
// Calculators with reviewed: false show an honest "pending review" state
// and never display unconfirmed numbers.

import {
  CEMENT_KG_PER_M3,
  LAND_UNITS,
  rebarKgPerM,
  sptDescription,
  type CalcDef,
  type FieldDef,
  type Vals,
  num,
  str,
} from './types.ts'

const lenUnit = [
  { value: 'm', factor: 1 },
  { value: 'cm', factor: 0.01 },
  { value: 'mm', factor: 0.001 },
]

const fNum = (
  key: string,
  labelKey: string,
  def: number,
  opts?: Partial<FieldDef>,
): FieldDef => ({ key, labelKey, type: 'number', def, min: 0, step: 0.1, ...opts })

const fLen = (key: string, labelKey: string, def: number): FieldDef => ({
  key,
  labelKey,
  type: 'number',
  def,
  min: 0,
  step: 0.1,
  unit: 'm',
  unitOptions: lenUnit,
})

const fSel = (
  key: string,
  labelKey: string,
  def: string,
  options: { value: string; labelKey: string }[],
): FieldDef => ({ key, labelKey, type: 'select', def, options })

const fWaste = (def = 5): FieldDef =>
  fNum('waste', 'in_waste', def, { step: 1, unit: '%' })
const fPrice = (labelKey = 'in_price'): FieldDef =>
  fNum('price', labelKey, 0, { step: 1 })
const fCount = (key: string, labelKey: string, def = 1): FieldDef =>
  fNum(key, labelKey, def, { step: 1 })

const ECP = ['ECP 203']
const ECP_SOIL = ['ECP 202']

export const CALC_DEFS: CalcDef[] = [
  // ── Concrete (7) ──────────────────────────────────────────────
  {
    id: 'concMix',
    cat: 'concrete',
    reviewed: true,
    codeRefs: ECP,
    priceLabelKey: 'in_price_m3',
    fields: [
      fLen('length', 'in_length', 10),
      fLen('width', 'in_width', 5),
      fLen('thickness', 'in_thickness', 0.2),
      fNum('cement', 'in_cement_kg_m3', 350, { step: 10 }),
      fWaste(5),
      fPrice('in_price_m3'),
    ],
    compute: (v: Vals) => {
      const vol = num(v, 'length') * num(v, 'width') * num(v, 'thickness')
      const vw = vol * (1 + num(v, 'waste') / 100)
      const cementKg = vw * num(v, 'cement')
      return [
        { labelKey: 'r_volume', value: vw, unit: 'm³' },
        { labelKey: 'r_cementBags', value: Math.ceil(cementKg / 50), unit: 'bag', decimals: 0 },
        { labelKey: 'r_cementKg', value: cementKg, unit: 'kg' },
        { labelKey: 'r_sand', value: vw * 0.44, unit: 'm³' },
        { labelKey: 'r_gravel', value: vw * 0.88, unit: 'm³' },
        { labelKey: 'r_water', value: vw * 175, unit: 'L', decimals: 0 },
      ]
    },
  },
  {
    id: 'concSlab',
    cat: 'concrete',
    reviewed: true,
    codeRefs: ECP,
    priceLabelKey: 'in_price_m3',
    fields: [fLen('length', 'in_length', 10), fLen('width', 'in_width', 5), fLen('thickness', 'in_thickness', 0.2), fWaste(5), fPrice('in_price_m3')],
    compute: (v: Vals) => {
      const vol = num(v, 'length') * num(v, 'width') * num(v, 'thickness')
      return [
        { labelKey: 'r_volume', value: vol, unit: 'm³' },
        { labelKey: 'r_volumeWaste', value: vol * (1 + num(v, 'waste') / 100), unit: 'm³' },
        { labelKey: 'r_area', value: num(v, 'length') * num(v, 'width'), unit: 'm²' },
      ]
    },
  },
  {
    id: 'concFooting',
    cat: 'concrete',
    reviewed: true,
    codeRefs: ECP,
    primaryIndex: 1,
    priceLabelKey: 'in_price_m3',
    fields: [
      fCount('count', 'in_count_footings', 4),
      fLen('length', 'in_length', 2),
      fLen('width', 'in_width', 2),
      fLen('depth', 'in_depth', 0.6),
      fWaste(5),
      fPrice('in_price_m3'),
    ],
    compute: (v: Vals) => {
      const one = num(v, 'length') * num(v, 'width') * num(v, 'depth')
      const total = one * num(v, 'count')
      return [
        { labelKey: 'r_volumeOne', value: one, unit: 'm³' },
        { labelKey: 'r_volume', value: total, unit: 'm³' },
        { labelKey: 'r_volumeWaste', value: total * (1 + num(v, 'waste') / 100), unit: 'm³' },
      ]
    },
  },
  {
    id: 'concColumn',
    cat: 'concrete',
    reviewed: true,
    codeRefs: ECP,
    primaryIndex: 1,
    priceLabelKey: 'in_price_m3',
    fields: [
      fSel('shape', 'in_shape', 'square', [
        { value: 'square', labelKey: 'opt_square' },
        { value: 'round', labelKey: 'opt_round' },
      ]),
      fCount('count', 'in_count_columns', 10),
      fLen('width', 'in_width', 0.3),
      fLen('depth', 'in_depth', 0.3),
      fLen('height', 'in_height', 3),
      fWaste(3),
      fPrice('in_price_m3'),
    ],
    compute: (v: Vals) => {
      const shape = str(v, 'shape', 'square')
      const area =
        shape === 'round'
          ? (Math.PI * Math.pow(num(v, 'width'), 2)) / 4
          : num(v, 'width') * num(v, 'depth')
      const one = area * num(v, 'height')
      const total = one * num(v, 'count')
      return [
        { labelKey: 'r_volumeOne', value: one, unit: 'm³' },
        { labelKey: 'r_volume', value: total, unit: 'm³' },
        { labelKey: 'r_volumeWaste', value: total * (1 + num(v, 'waste') / 100), unit: 'm³' },
      ]
    },
  },
  {
    id: 'concBeam',
    cat: 'concrete',
    reviewed: true,
    codeRefs: ECP,
    primaryIndex: 1,
    priceLabelKey: 'in_price_m3',
    fields: [
      fCount('count', 'in_count_beams', 6),
      fLen('length', 'in_length', 5),
      fLen('width', 'in_width', 0.25),
      fLen('height', 'in_height', 0.6),
      fWaste(3),
      fPrice('in_price_m3'),
    ],
    compute: (v: Vals) => {
      const one = num(v, 'length') * num(v, 'width') * num(v, 'height')
      const total = one * num(v, 'count')
      return [
        { labelKey: 'r_volumeOne', value: one, unit: 'm³' },
        { labelKey: 'r_volume', value: total, unit: 'm³' },
        { labelKey: 'r_volumeWaste', value: total * (1 + num(v, 'waste') / 100), unit: 'm³' },
      ]
    },
  },
  {
    id: 'concGrade',
    cat: 'concrete',
    reviewed: true,
    codeRefs: ECP,
    priceLabelKey: 'in_price_m3',
    fields: [
      fSel('grade', 'in_grade', 'C25/30', [
        { value: 'C20/25', labelKey: 'opt_C20' },
        { value: 'C25/30', labelKey: 'opt_C25' },
        { value: 'C30/37', labelKey: 'opt_C30' },
        { value: 'C35/45', labelKey: 'opt_C35' },
      ]),
      fNum('volume', 'in_volume_m3', 10, { unit: 'm³' }),
      fWaste(5),
      fPrice('in_price_m3'),
    ],
    compute: (v: Vals) => {
      const grade = str(v, 'grade', 'C25/30')
      const vw = num(v, 'volume') * (1 + num(v, 'waste') / 100)
      const cementKg = vw * (CEMENT_KG_PER_M3[grade] ?? 350)
      return [
        { labelKey: 'r_volume', value: vw, unit: 'm³' },
        { labelKey: 'r_cementBags', value: Math.ceil(cementKg / 50), unit: 'bag', decimals: 0 },
        { labelKey: 'r_cementKg', value: cementKg, unit: 'kg' },
        { labelKey: 'r_sand', value: vw * 0.44, unit: 'm³' },
        { labelKey: 'r_gravel', value: vw * 0.88, unit: 'm³' },
        { labelKey: 'r_water', value: vw * 175, unit: 'L', decimals: 0 },
      ]
    },
  },
  {
    id: 'formwork',
    cat: 'concrete',
    reviewed: true,
    codeRefs: ECP,
    primaryIndex: 1,
    priceLabelKey: 'in_price_m2',
    fields: [
      fSel('element', 'in_element', 'slab', [
        { value: 'slab', labelKey: 'opt_slab' },
        { value: 'beam', labelKey: 'opt_beam' },
        { value: 'column', labelKey: 'opt_column' },
        { value: 'footing', labelKey: 'opt_footing' },
      ]),
      fCount('count', 'in_count', 1),
      fLen('length', 'in_length', 5),
      fLen('width', 'in_width', 0.25),
      fLen('height', 'in_height', 0.6),
      fWaste(5),
      fPrice('in_price_m2'),
    ],
    compute: (v: Vals) => {
      const el = str(v, 'element', 'slab')
      const L = num(v, 'length')
      const W = num(v, 'width')
      const H = num(v, 'height')
      let one = L * W
      if (el === 'beam') one = (2 * H + W) * L
      if (el === 'column') one = 2 * (W + H) * L
      if (el === 'footing') one = 2 * (L + W) * H
      const total = one * num(v, 'count')
      return [
        { labelKey: 'r_formworkOne', value: one, unit: 'm²' },
        { labelKey: 'r_formwork', value: total, unit: 'm²' },
        { labelKey: 'r_formworkWaste', value: total * (1 + num(v, 'waste') / 100), unit: 'm²' },
      ]
    },
  },
  // ── Rebar (4) ─────────────────────────────────────────────────
  {
    id: 'rebarWeight',
    cat: 'rebar',
    reviewed: true,
    codeRefs: ['ECP 203', 'ES 262'],
    priceLabelKey: 'in_price_ton',
    fields: [
      fSel('diameter', 'in_diameter', '12', [
        '6', '8', '10', '12', '14', '16', '18', '20', '22', '25', '28', '32',
      ].map((d) => ({ value: d, labelKey: 'opt_dia_' + d })),
      ),
      fNum('barLength', 'in_bar_length', 12, { unit: 'm', unitOptions: lenUnit }),
      fCount('bars', 'in_bars', 10),
      fWaste(3),
      fPrice('in_price_ton'),
    ],
    compute: (v: Vals) => {
      const kgm = rebarKgPerM(Number(str(v, 'diameter', '12')))
      const total = kgm * num(v, 'barLength') * num(v, 'bars')
      return [
        { labelKey: 'r_weight', value: total, unit: 'kg', decimals: 1 },
        { labelKey: 'r_weightWaste', value: total * (1 + num(v, 'waste') / 100), unit: 'kg', decimals: 1 },
        { labelKey: 'r_weightTon', value: total / 1000, unit: 't' },
        { labelKey: 'r_kgPerM', value: kgm, unit: 'kg/m' },
      ]
    },
  },
  {
    id: 'rebarSlab',
    cat: 'rebar',
    reviewed: true,
    codeRefs: ['ECP 203'],
    priceLabelKey: 'in_price_ton',
    fields: [
      fNum('area', 'in_area_m2', 100, { unit: 'm²' }),
      fNum('kgPerM2', 'in_kg_per_m2', 90, { step: 5, unit: 'kg/m²' }),
      fWaste(5),
      fPrice('in_price_ton'),
    ],
    compute: (v: Vals) => {
      const total = num(v, 'area') * num(v, 'kgPerM2')
      return [
        { labelKey: 'r_weight', value: total, unit: 'kg', decimals: 0 },
        { labelKey: 'r_weightWaste', value: total * (1 + num(v, 'waste') / 100), unit: 'kg', decimals: 0 },
        { labelKey: 'r_weightTon', value: total / 1000, unit: 't' },
      ]
    },
  },
  {
    id: 'stirrups',
    cat: 'rebar',
    reviewed: true,
    codeRefs: ['ECP 203'],
    fields: [
      fLen('beamLength', 'in_beam_length', 5),
      fNum('spacing', 'in_spacing', 0.15, { step: 0.05, unit: 'm', unitOptions: lenUnit }),
      fLen('stirrupLength', 'in_stirrup_length', 1.4),
      fSel('diameter', 'in_diameter', '8', ['6', '8', '10'].map((d) => ({ value: d, labelKey: 'opt_dia_' + d }))),
      fWaste(5),
    ],
    compute: (v: Vals) => {
      const count = Math.floor(num(v, 'beamLength') / num(v, 'spacing')) + 1
      const totalLen = count * num(v, 'stirrupLength')
      const weight = totalLen * rebarKgPerM(Number(str(v, 'diameter', '8')))
      return [
        { labelKey: 'r_stirrupCount', value: count, unit: 'pcs', decimals: 0 },
        { labelKey: 'r_lengthTotal', value: totalLen, unit: 'm' },
        { labelKey: 'r_weight', value: weight * (1 + num(v, 'waste') / 100), unit: 'kg', decimals: 1 },
      ]
    },
  },
  {
    id: 'rebarCost',
    cat: 'rebar',
    reviewed: true,
    codeRefs: [],
    fields: [
      fNum('weight', 'in_weight_kg', 1000, { unit: 'kg' }),
      fNum('priceTon', 'in_price_ton', 0, { step: 100 }),
    ],
    compute: (v: Vals) => [
      { labelKey: 'r_cost', value: (num(v, 'weight') / 1000) * num(v, 'priceTon'), unit: 'EGP', decimals: 0 },
    ],
  },
  // ── Masonry (4) ───────────────────────────────────────────────
  {
    id: 'bricks',
    cat: 'masonry',
    reviewed: true,
    codeRefs: ['ECP 203'],
    priceLabelKey: 'in_price_1000',
    fields: [
      fNum('area', 'in_wall_area', 100, { unit: 'm²' }),
      fNum('openings', 'in_openings', 10, { unit: 'm²' }),
      fSel('size', 'in_brick_size', 'half', [
        { value: 'half', labelKey: 'opt_brick_half' },
        { value: 'full', labelKey: 'opt_brick_full' },
      ]),
      fWaste(5),
      fPrice('in_price_1000'),
    ],
    compute: (v: Vals) => {
      const net = Math.max(0, num(v, 'area') - num(v, 'openings'))
      const rate = str(v, 'size', 'half') === 'half' ? 55 : 110
      const qty = net * rate * (1 + num(v, 'waste') / 100)
      return [
        { labelKey: 'r_netArea', value: net, unit: 'm²' },
        { labelKey: 'r_bricks', value: Math.ceil(qty), unit: 'pcs', decimals: 0 },
        { labelKey: 'r_mortar', value: net * 0.02, unit: 'm³' },
      ]
    },
  },
  {
    id: 'blocks',
    cat: 'masonry',
    reviewed: true,
    codeRefs: ['ECP 203'],
    priceLabelKey: 'in_price_block',
    fields: [
      fNum('area', 'in_wall_area', 100, { unit: 'm²' }),
      fNum('openings', 'in_openings', 10, { unit: 'm²' }),
      fWaste(5),
      fPrice('in_price_block'),
    ],
    compute: (v: Vals) => {
      const net = Math.max(0, num(v, 'area') - num(v, 'openings'))
      const qty = net * 12.5 * (1 + num(v, 'waste') / 100)
      return [
        { labelKey: 'r_netArea', value: net, unit: 'm²' },
        { labelKey: 'r_blocks', value: Math.ceil(qty), unit: 'pcs', decimals: 0 },
        { labelKey: 'r_mortar', value: net * 0.015, unit: 'm³' },
      ]
    },
  },
  {
    id: 'plaster',
    cat: 'masonry',
    reviewed: true,
    codeRefs: ['ECP 203'],
    priceLabelKey: 'in_price_m2',
    fields: [
      fNum('area', 'in_wall_area', 100, { unit: 'm²' }),
      fNum('openings', 'in_openings', 10, { unit: 'm²' }),
      fNum('thickness', 'in_thickness_mm', 15, { step: 1, unit: 'mm' }),
      fSel('ratio', 'in_ratio', '1:4', [
        { value: '1:4', labelKey: 'opt_ratio_14' },
        { value: '1:6', labelKey: 'opt_ratio_16' },
      ]),
      fWaste(5),
      fPrice('in_price_m2'),
    ],
    compute: (v: Vals) => {
      const net = Math.max(0, num(v, 'area') - num(v, 'openings'))
      const vol = (net * num(v, 'thickness')) / 1000
      const vw = vol * (1 + num(v, 'waste') / 100)
      const cementKg = vw * (str(v, 'ratio', '1:4') === '1:4' ? 360 : 300)
      return [
        { labelKey: 'r_netArea', value: net, unit: 'm²' },
        { labelKey: 'r_plasterVol', value: vw, unit: 'm³' },
        { labelKey: 'r_cementBags', value: Math.ceil(cementKg / 50), unit: 'bag', decimals: 0 },
        { labelKey: 'r_sand', value: vw * 0.8, unit: 'm³' },
        { labelKey: 'r_water', value: vw * 150, unit: 'L', decimals: 0 },
      ]
    },
  },
  {
    id: 'mortar',
    cat: 'masonry',
    reviewed: true,
    codeRefs: ['ECP 203'],
    fields: [
      fNum('area', 'in_area_m2', 100, { unit: 'm²' }),
      fNum('thickness', 'in_thickness_mm', 20, { step: 1, unit: 'mm' }),
      fSel('ratio', 'in_ratio', '1:4', [
        { value: '1:4', labelKey: 'opt_ratio_14' },
        { value: '1:6', labelKey: 'opt_ratio_16' },
      ]),
      fWaste(5),
    ],
    compute: (v: Vals) => {
      const vol = (num(v, 'area') * num(v, 'thickness')) / 1000
      const vw = vol * (1 + num(v, 'waste') / 100)
      const cementKg = vw * (str(v, 'ratio', '1:4') === '1:4' ? 360 : 300)
      return [
        { labelKey: 'r_mortarVol', value: vw, unit: 'm³' },
        { labelKey: 'r_cementBags', value: Math.ceil(cementKg / 50), unit: 'bag', decimals: 0 },
        { labelKey: 'r_sand', value: vw * 0.8, unit: 'm³' },
      ]
    },
  },
  // ── Finishing (4) ─────────────────────────────────────────────
  {
    id: 'tiles',
    cat: 'finishing',
    reviewed: true,
    codeRefs: [],
    priceLabelKey: 'in_price_m2',
    fields: [
      fNum('area', 'in_floor_area', 50, { unit: 'm²' }),
      fSel('size', 'in_tile_size', '60x60', [
        { value: '60x60', labelKey: 'opt_tile_6060' },
        { value: '30x30', labelKey: 'opt_tile_3030' },
        { value: '120x60', labelKey: 'opt_tile_12060' },
      ]),
      fWaste(7),
      fPrice('in_price_m2'),
    ],
    costFrom: 'field',
    costField: 'area',
    compute: (v: Vals) => {
      const size = str(v, 'size', '60x60')
      const perM2 = size === '60x60' ? 2.78 : size === '30x30' ? 11.11 : 1.39
      const tiles = num(v, 'area') * perM2 * (1 + num(v, 'waste') / 100)
      return [
        { labelKey: 'r_tiles', value: Math.ceil(tiles), unit: 'pcs', decimals: 0 },
        { labelKey: 'r_adhesiveBags', value: Math.ceil((num(v, 'area') * 5) / 25), unit: 'bag', decimals: 0 },
        { labelKey: 'r_groutKg', value: num(v, 'area') * 0.3, unit: 'kg', decimals: 1 },
      ]
    },
  },
  {
    id: 'paint',
    cat: 'finishing',
    reviewed: true,
    codeRefs: [],
    priceLabelKey: 'in_price_litre',
    fields: [
      fNum('area', 'in_wall_area', 100, { unit: 'm²' }),
      fNum('openings', 'in_openings', 10, { unit: 'm²' }),
      fCount('coats', 'in_coats', 2),
      fNum('coverage', 'in_coverage', 10, { step: 1, unit: 'm²/L' }),
      fWaste(5),
      fPrice('in_price_litre'),
    ],
    compute: (v: Vals) => {
      const net = Math.max(0, num(v, 'area') - num(v, 'openings'))
      const paint = ((net * num(v, 'coats')) / num(v, 'coverage')) * (1 + num(v, 'waste') / 100)
      return [
        { labelKey: 'r_netArea', value: net, unit: 'm²' },
        { labelKey: 'r_paint', value: paint, unit: 'L', decimals: 1 },
        { labelKey: 'r_primer', value: net / num(v, 'coverage'), unit: 'L', decimals: 1 },
        { labelKey: 'r_puttyKg', value: net * 1.2, unit: 'kg', decimals: 0 },
      ]
    },
  },
  {
    id: 'gypsum',
    cat: 'finishing',
    reviewed: true,
    codeRefs: [],
    priceLabelKey: 'in_price_board',
    fields: [
      fNum('area', 'in_ceiling_area', 30, { unit: 'm²' }),
      fWaste(5),
      fPrice('in_price_board'),
    ],
    compute: (v: Vals) => {
      const boards = (num(v, 'area') / 2.88) * (1 + num(v, 'waste') / 100)
      return [
        { labelKey: 'r_boards', value: Math.ceil(boards), unit: 'pcs', decimals: 0 },
        { labelKey: 'r_channelsM', value: num(v, 'area') * 2.5, unit: 'm' },
        { labelKey: 'r_screws', value: Math.ceil(num(v, 'area') * 20), unit: 'pcs', decimals: 0 },
      ]
    },
  },
  {
    id: 'stairs',
    cat: 'finishing',
    reviewed: true,
    codeRefs: ['ECP 201'],
    fields: [
      fLen('floorHeight', 'in_floor_height', 3),
      fNum('riser', 'in_riser', 0.15, { step: 0.01, unit: 'm', unitOptions: lenUnit }),
      fNum('tread', 'in_tread', 0.3, { step: 0.01, unit: 'm', unitOptions: lenUnit }),
      fLen('width', 'in_width', 1.2),
    ],
    compute: (v: Vals) => {
      const steps = Math.ceil(num(v, 'floorHeight') / num(v, 'riser'))
      const going = steps * num(v, 'tread')
      const vol = steps * ((num(v, 'tread') * num(v, 'riser')) / 2) * num(v, 'width')
      return [
        { labelKey: 'r_steps', value: steps, unit: 'step', decimals: 0 },
        { labelKey: 'r_going', value: going, unit: 'm' },
        { labelKey: 'r_volume', value: vol, unit: 'm³' },
      ]
    },
  },
  // ── Soil (3) ──────────────────────────────────────────────────
  {
    id: 'excavation',
    cat: 'soil',
    reviewed: true,
    codeRefs: ECP_SOIL,
    priceLabelKey: 'in_price_m3',
    fields: [
      fLen('length', 'in_length', 10),
      fLen('width', 'in_width', 8),
      fLen('depth', 'in_depth', 2),
      fNum('swell', 'in_swell', 20, { step: 5, unit: '%' }),
      fPrice('in_price_m3'),
    ],
    compute: (v: Vals) => {
      const bank = num(v, 'length') * num(v, 'width') * num(v, 'depth')
      return [
        { labelKey: 'r_bankVol', value: bank, unit: 'm³' },
        { labelKey: 'r_looseVol', value: bank * (1 + num(v, 'swell') / 100), unit: 'm³' },
      ]
    },
  },
  {
    id: 'backfill',
    cat: 'soil',
    reviewed: true,
    codeRefs: ECP_SOIL,
    priceLabelKey: 'in_price_m3',
    fields: [
      fNum('excavation', 'in_excavation_m3', 160, { unit: 'm³' }),
      fNum('footingVol', 'in_footing_vol', 20, { unit: 'm³' }),
      fWaste(5),
      fPrice('in_price_m3'),
    ],
    compute: (v: Vals) => {
      const back = Math.max(0, num(v, 'excavation') - num(v, 'footingVol'))
      return [
        { labelKey: 'r_backfill', value: back, unit: 'm³' },
        { labelKey: 'r_backfillWaste', value: back * (1 + num(v, 'waste') / 100), unit: 'm³' },
      ]
    },
  },
  {
    id: 'sptClass',
    cat: 'soil',
    reviewed: true,
    codeRefs: ['ASTM D1586', 'ECP 202'],
    fields: [
      fNum('n', 'in_spt_n', 15, { step: 1, unit: 'blows/300mm' }),
      fSel('soil', 'in_soil_type', 'sand', [
        { value: 'sand', labelKey: 'opt_sand' },
        { value: 'clay', labelKey: 'opt_clay' },
      ]),
    ],
    compute: (v: Vals) => [
      {
        labelKey: 'r_sptClass',
        value: 0,
        unit: '',
        textKey: sptDescription(Math.round(num(v, 'n')), str(v, 'soil', 'sand') === 'clay' ? 'clay' : 'sand'),
      },
    ],
  },
  // ── Water (2) ─────────────────────────────────────────────────
  {
    id: 'tankVol',
    cat: 'water',
    reviewed: true,
    codeRefs: [],
    fields: [
      fLen('length', 'in_length', 2),
      fLen('width', 'in_width', 1.5),
      fLen('height', 'in_height', 1.5),
    ],
    compute: (v: Vals) => {
      const vol = num(v, 'length') * num(v, 'width') * num(v, 'height')
      return [
        { labelKey: 'r_volume', value: vol, unit: 'm³' },
        { labelKey: 'r_volumeL', value: vol * 1000, unit: 'L', decimals: 0 },
      ]
    },
  },
  {
    id: 'curingWater',
    cat: 'water',
    reviewed: true,
    codeRefs: ['ECP 203'],
    fields: [
      fNum('volume', 'in_volume_m3', 10, { unit: 'm³' }),
      fCount('days', 'in_days', 7),
      fNum('litresPerDay', 'in_litres_day_m3', 25, { step: 5, unit: 'L/m³/day' }),
    ],
    compute: (v: Vals) => [
      { labelKey: 'r_water', value: num(v, 'volume') * num(v, 'days') * num(v, 'litresPerDay'), unit: 'L', decimals: 0 },
    ],
  },
  // ── MEP (6) ───────────────────────────────────────────────────
  {
    id: 'elecLoad',
    cat: 'mep',
    reviewed: true,
    codeRefs: ['ECP 201'],
    fields: [
      fNum('power', 'in_power_kw', 10, { step: 1, unit: 'kW' }),
      fSel('voltage', 'in_voltage', '380', [
        { value: '380', labelKey: 'opt_v380' },
        { value: '220', labelKey: 'opt_v220' },
      ]),
      fNum('pf', 'in_pf', 0.85, { step: 0.05 }),
    ],
    compute: (v: Vals) => {
      const p = num(v, 'power') * 1000
      const volt = Number(str(v, 'voltage', '380'))
      const pf = num(v, 'pf') || 0.85
      const current = volt === 380 ? p / (Math.sqrt(3) * volt * pf) : p / (volt * pf)
      return [
        { labelKey: 'r_current', value: current, unit: 'A', decimals: 1 },
        { labelKey: 'r_powerKva', value: num(v, 'power') / pf, unit: 'kVA', decimals: 1 },
      ]
    },
  },
  {
    id: 'voltDrop',
    cat: 'mep',
    reviewed: false,
    codeRefs: ['ECP 201'],
    fields: [],
    compute: () => [],
  },
  {
    id: 'plumbingFlow',
    cat: 'mep',
    reviewed: false,
    codeRefs: [],
    fields: [],
    compute: () => [],
  },
  {
    id: 'pumpHead',
    cat: 'mep',
    reviewed: false,
    codeRefs: [],
    fields: [],
    compute: () => [],
  },
  {
    id: 'acTonnage',
    cat: 'mep',
    reviewed: false,
    codeRefs: [],
    fields: [],
    compute: () => [],
  },
  {
    id: 'fireSprinkler',
    cat: 'mep',
    reviewed: false,
    codeRefs: [],
    fields: [],
    compute: () => [],
  },
  // ── Land / units (2) ──────────────────────────────────────────
  {
    id: 'areaConvert',
    cat: 'land',
    reviewed: true,
    codeRefs: [],
    fields: [
      fNum('value', 'in_area_value', 4200, { step: 1 }),
      fSel('from', 'in_from_unit', 'm2', LAND_UNITS.map((u) => ({ value: u.key, labelKey: 'unit_' + u.key }))),
    ],
    compute: (v: Vals) => {
      const from = LAND_UNITS.find((u) => u.key === str(v, 'from', 'm2')) ?? LAND_UNITS[0]
      const m2 = num(v, 'value') * from.m2
      return LAND_UNITS.map((u) => ({
        labelKey: 'unit_' + u.key,
        value: m2 / u.m2,
        unit: '',
        decimals: 3,
      }))
    },
  },
  {
    id: 'shoelace',
    cat: 'land',
    reviewed: true,
    codeRefs: [],
    fields: [],
    compute: () => [],
    custom: 'shoelace',
  },
  // ── Money (4) ─────────────────────────────────────────────────
  {
    id: 'profitMargin',
    cat: 'money',
    reviewed: true,
    codeRefs: [],
    fields: [
      fNum('cost', 'in_cost', 35000, { step: 100 }),
      fNum('sell', 'in_sell_price', 38500, { step: 100 }),
    ],
    compute: (v: Vals) => {
      const profit = num(v, 'sell') - num(v, 'cost')
      return [
        { labelKey: 'r_profit', value: profit, unit: 'EGP', decimals: 0 },
        { labelKey: 'r_margin', value: num(v, 'cost') > 0 ? (profit / num(v, 'cost')) * 100 : 0, unit: '%' },
        { labelKey: 'r_marginSell', value: num(v, 'sell') > 0 ? (profit / num(v, 'sell')) * 100 : 0, unit: '%' },
      ]
    },
  },
  {
    id: 'breakeven',
    cat: 'money',
    reviewed: true,
    codeRefs: [],
    fields: [
      fNum('fixed', 'in_fixed_cost', 50000, { step: 1000 }),
      fNum('sell', 'in_sell_per_unit', 500, { step: 10 }),
      fNum('variable', 'in_var_per_unit', 300, { step: 10 }),
    ],
    compute: (v: Vals) => {
      const margin = num(v, 'sell') - num(v, 'variable')
      return [
        {
          labelKey: 'r_breakevenUnits',
          value: margin > 0 ? num(v, 'fixed') / margin : 0,
          unit: 'unit',
          decimals: 0,
        },
        { labelKey: 'r_breakevenSales', value: margin > 0 ? (num(v, 'fixed') / margin) * num(v, 'sell') : 0, unit: 'EGP', decimals: 0 },
      ]
    },
  },
  {
    id: 'equipProfit',
    cat: 'money',
    reviewed: true,
    codeRefs: [],
    fields: [
      fNum('revenue', 'in_daily_revenue', 3000, { step: 100 }),
      fNum('rent', 'in_daily_rent', 1500, { step: 100 }),
      fNum('fuel', 'in_daily_fuel', 400, { step: 50 }),
      fCount('days', 'in_days', 20),
    ],
    compute: (v: Vals) => {
      const daily = num(v, 'revenue') - num(v, 'rent') - num(v, 'fuel')
      return [
        { labelKey: 'r_dailyProfit', value: daily, unit: 'EGP', decimals: 0 },
        { labelKey: 'r_totalProfit', value: daily * num(v, 'days'), unit: 'EGP', decimals: 0 },
      ]
    },
  },
  {
    id: 'labourWages',
    cat: 'money',
    reviewed: true,
    codeRefs: [],
    fields: [
      fCount('workers', 'in_workers', 8),
      fNum('wage', 'in_daily_wage', 350, { step: 10 }),
      fCount('days', 'in_days', 26),
      fNum('staffSalary', 'in_staff_salary', 12000, { step: 500 }),
      fCount('months', 'in_months', 1),
    ],
    compute: (v: Vals) => {
      const crew = num(v, 'workers') * num(v, 'wage') * num(v, 'days')
      const staff = num(v, 'staffSalary') * num(v, 'months')
      return [
        { labelKey: 'r_crewWages', value: crew, unit: 'EGP', decimals: 0 },
        { labelKey: 'r_staffWages', value: staff, unit: 'EGP', decimals: 0 },
        { labelKey: 'r_totalWages', value: crew + staff, unit: 'EGP', decimals: 0 },
      ]
    },
  },
  // ── Project roll-up (1, custom renderer) ──────────────────────
  {
    id: 'rollup',
    cat: 'project',
    reviewed: true,
    codeRefs: ['ECP 203'],
    fields: [],
    compute: () => [],
    custom: 'rollup',
  },
]

export const CATEGORIES = [
  'concrete',
  'rebar',
  'masonry',
  'finishing',
  'soil',
  'water',
  'mep',
  'land',
  'money',
  'project',
] as const
