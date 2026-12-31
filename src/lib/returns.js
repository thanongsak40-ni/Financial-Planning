/**
 * ผลตอบแทนพอร์ตรายปี — ทุกตัวเลขมาจากที่ผู้ใช้กรอกเอง
 *
 * แต่ละปีกรอกแค่ "เงินลงทุนของปี" กับ "มูลค่าพอร์ตสิ้นปี"
 * มูลค่าสิ้นปีถูกยกไปเป็นยอดตั้งต้นของปีถัดไปเอง
 *
 *   เงินที่ทำงานในปีนั้น = ยอดยกมา + เงินลงทุนของปี
 *   ผลตอบแทน           = มูลค่าพอร์ตสิ้นปี − เงินที่ทำงานในปีนั้น
 *   ผลตอบแทน %         = ผลตอบแทน ÷ เงินที่ทำงานในปีนั้น
 *
 * แถวที่เก็บ: { id, year, invested, value }  (value = มูลค่าสิ้นปี, null = ยังไม่กรอก)
 */

const isSet = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))
const num = (v) => (isSet(v) ? Number(v) : 0)
const byYear = (a, b) => a.year - b.year

export function yearlyReturns(rows) {
  const sorted = [...rows].sort(byYear)

  let balance = 0
  let invested = 0
  let growth = 1
  let latest = null // ปีล่าสุดที่กรอกมูลค่าแล้ว — การ์ดสรุปยึดปีนี้ ไม่ใช่ปีที่ยังว่าง
  const rates = []
  const gaps = []

  const years = sorted.map((r, i) => {
    const opening = balance
    const base = opening + num(r.invested)
    // ยังไม่กรอก ≠ เหลือ 0 บาท — ปีที่ยังไม่จบต้องไม่กลายเป็นขาดทุน 100%
    const entered = isSet(r.value)
    const gain = entered ? Number(r.value) - base : null
    const rate = entered && base > 0 ? gain / base : null

    balance = entered ? Number(r.value) : base
    invested += num(r.invested)

    if (rate !== null) {
      rates.push(rate)
      growth *= Math.max(0, 1 + rate)
    }
    if (entered) latest = { year: r.year, value: balance, invested, gain: balance - invested }

    const prev = sorted[i - 1]
    if (prev) for (let y = prev.year + 1; y < r.year; y++) gaps.push(y)

    return { ...r, opening, base, entered, gain, rate }
  })

  const n = rates.length
  return {
    years,
    gaps,
    // ปีที่ข้ามไม่กรอกมูลค่า ทั้งที่ปีหลังกรอกแล้ว — ผลตอบแทนสองปีจะไปกองอยู่ปีหลัง
    skipped: years.filter((y) => !y.entered && latest && y.year < latest.year).map((y) => y.year),
    latest,
    counted: n,
    // เฉลี่ยธรรมดา = เอา % ของทุกปีมาบวกกันแล้วหารจำนวนปี
    average: n ? rates.reduce((s, r) => s + r, 0) / n : null,
    // ทบต้นต่อปี = อัตราคงที่ที่ถ้าได้เท่ากันทุกปีจะโตเท่าของจริง
    compound: n ? growth ** (1 / n) - 1 : null,
    // ทบต้นสะสม = โตรวมกี่ % ตั้งแต่ปีแรก
    cumulative: n ? growth - 1 : null,
  }
}

/**
 * เวอร์ชันแรกเก็บผลตอบแทน (gain เป็นบาท หรือ rate เป็น %) แทนมูลค่าสิ้นปี
 * แปลงให้ตอนอ่าน ตัวเลขที่เคยกรอกจึงไม่หาย และไม่ต้องกรอกใหม่
 */
function upgrade(rows) {
  let balance = 0
  return [...rows].sort(byYear).map(({ gain, rate, ...r }) => {
    const base = balance + num(r.invested)
    let value = isSet(r.value) ? Number(r.value) : null
    if (!('value' in r)) {
      if (isSet(rate)) value = base * (1 + Number(rate) / 100)
      else if (isSet(gain)) value = base + Number(gain)
      if (value !== null) value = Math.round(value * 100) / 100
    }
    balance = value ?? base
    return { ...r, value }
  })
}

/** อ่านค่าที่เก็บไว้ — เสียรูปหรือยังไม่เคยกรอก คืนรายการว่าง */
export function readReturnRows(raw) {
  try {
    const rows = JSON.parse(raw ?? '')?.rows
    return Array.isArray(rows) ? upgrade(rows.filter((r) => Number.isInteger(r?.year))) : []
  } catch {
    return []
  }
}

/** ข้อความที่พิมพ์ → ตัวเลข · ว่างหรือพิมพ์ค้างแค่ "-" คืน null (ไม่ใช่ 0) */
export function parseAmount(text) {
  const t = String(text ?? '').replace(/,/g, '')
  if (!/\d/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
