/**
 * ผลตอบแทนพอร์ตรายปี — ทุกตัวเลขมาจากที่ผู้ใช้กรอกเอง
 *
 * แต่ละปีกรอกแค่ "เงินลงทุนของปี" กับ "ผลตอบแทน" (เป็นบาทหรือ % ก็ได้)
 * ยอดรวมสิ้นปีถูกยกไปเป็นยอดตั้งต้นของปีถัดไปเอง
 *
 *   เงินที่ทำงานในปีนั้น = ยอดยกมา + เงินลงทุนของปี
 *   ผลตอบแทน %         = ผลตอบแทน ÷ เงินที่ทำงานในปีนั้น
 *   ยอดรวมสิ้นปี        = เงินที่ทำงานในปีนั้น + ผลตอบแทน
 *
 * แถวที่เก็บ: { id, year, invested, gain, rate }
 * gain กับ rate มีค่าได้ทีละตัว — ตัวที่ผู้ใช้พิมพ์ล่าสุดคือตัวจริง อีกตัวคำนวณ
 * แก้เงินลงทุนทีหลัง ตัวที่พิมพ์ไว้จึงไม่ขยับ และไม่มีเศษปัดสะสม
 */

const isSet = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))
const num = (v) => (isSet(v) ? Number(v) : 0)

export function yearlyReturns(rows) {
  const sorted = [...rows].sort((a, b) => a.year - b.year)

  let balance = 0
  let totalInvested = 0
  let totalGain = 0
  let growth = 1
  const rates = []
  const gaps = []

  const years = sorted.map((r, i) => {
    const opening = balance
    const base = opening + num(r.invested)
    const typedRate = isSet(r.rate)
    // ยังไม่กรอก ≠ ได้ 0% — ปีที่ยังไม่จบต้องไม่ไปฉุดค่าเฉลี่ย
    const entered = typedRate || isSet(r.gain)
    const gain = typedRate ? (base * Number(r.rate)) / 100 : num(r.gain)
    const rate = !entered ? null : typedRate ? Number(r.rate) / 100 : base > 0 ? gain / base : null

    balance = base + gain
    totalInvested += num(r.invested)
    totalGain += gain

    if (rate !== null && base > 0) {
      rates.push(rate)
      // ขาดทุนเกินเงินที่มี (-100%) ถือว่าหมดพอร์ต ไม่ให้ตัวคูณติดลบ
      growth *= Math.max(0, 1 + rate)
    }

    const prev = sorted[i - 1]
    if (prev) for (let y = prev.year + 1; y < r.year; y++) gaps.push(y)

    return { ...r, opening, base, entered, gain: entered ? gain : null, rate, closing: balance }
  })

  const n = rates.length
  return {
    years,
    gaps,
    closing: balance,
    totalInvested,
    totalGain,
    counted: n,
    // เฉลี่ยธรรมดา = เอา % ของทุกปีมาบวกกันแล้วหารจำนวนปี
    average: n ? rates.reduce((s, r) => s + r, 0) / n : null,
    // ทบต้นต่อปี = อัตราคงที่ที่ถ้าได้เท่ากันทุกปีจะโตเท่าของจริง
    compound: n ? growth ** (1 / n) - 1 : null,
    // ทบต้นสะสม = โตรวมกี่ % ตั้งแต่ปีแรก
    cumulative: n ? growth - 1 : null,
  }
}

/** อ่านค่าที่เก็บไว้ — เสียรูปหรือยังไม่เคยกรอก คืนรายการว่าง */
export function readReturnRows(raw) {
  try {
    const rows = JSON.parse(raw ?? '')?.rows
    return Array.isArray(rows) ? rows.filter((r) => Number.isInteger(r?.year)) : []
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
