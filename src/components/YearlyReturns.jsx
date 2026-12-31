import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, LineChart, AlertTriangle } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useSetSetting } from '../hooks/useData'
import { useToast } from './Toast'
import { Section, StatCard, Empty, ConfirmButton } from './ui'
import { newId } from '../lib/retire'
import { fmt0, fmtExact, fmtSigned } from '../lib/format'
import { yearlyReturns, readReturnRows, parseAmount } from '../lib/returns'

/**
 * ผลตอบแทนพอร์ตรายปี — กรอกเองทั้งหมด ไม่ดึงตัวเลขจากเมนูอื่น
 *
 * แก้ได้ทุกช่องตลอดเวลา แก้ปีเก่าแล้วยอดยกมาของปีถัด ๆ ไปขยับตามทันที
 * เก็บเป็นเอกสารเดียวใน settings แบบเดียวกับหน้าคำนวณผลตอบแทน
 */

const SETTING_KEY = 'portfolio_returns'
const SAVE_DELAY = 800

/** +12.34% / −5.00% */
const pctText = (v) =>
  v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(2)}%`

const toneOf = (v) => (v > 0 ? 'income' : v < 0 ? 'expense' : 'neutral')

export default function YearlyReturns({ settings }) {
  const { rows, update } = useReturnRows(settings)
  const r = useMemo(() => yearlyReturns(rows), [rows])

  const thisYear = new Date().getFullYear()
  const firstYear = r.years[0]?.year
  const lastYear = r.years.at(-1)?.year

  const addYear = (year) =>
    update((prev) => [...prev, { id: newId('y'), year, invested: null, gain: null, rate: null }])
  const patch = (id, fields) => update((prev) => prev.map((x) => (x.id === id ? { ...x, ...fields } : x)))
  const remove = (id) => update((prev) => prev.filter((x) => x.id !== id))

  if (!rows.length) {
    return (
      <Section>
        <Empty
          icon={LineChart}
          title="ยังไม่มีข้อมูลผลตอบแทน"
          hint="ใส่เงินลงทุนและผลตอบแทนของแต่ละปี ระบบคิดเป็น % ให้ และยกยอดรวมไปปีถัดไปเอง"
          action={
            <button onClick={() => addYear(thisYear)} className="btn-primary">
              <Plus size={16} /> เริ่มที่ปี {thisYear}
            </button>
          }
        />
      </Section>
    )
  }

  const usedYears = new Set(rows.map((x) => x.year))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="ยอดรวมพอร์ต" value={r.closing} hint={`สิ้นปี ${lastYear}`} />
        <StatCard
          label="กำไรรวม"
          value={fmtSigned(r.totalGain)}
          unit={null}
          tone={toneOf(r.totalGain)}
          hint={`จากเงินที่ใส่ ${fmt0(r.totalInvested)}`}
        />
        <StatCard
          label="เฉลี่ยต่อปี"
          value={pctText(r.average)}
          unit={null}
          tone={toneOf(r.average)}
          hint={r.counted ? `เฉลี่ยจาก ${r.counted} ปี` : 'ยังไม่ได้ใส่ผลตอบแทน'}
        />
        <StatCard
          label="ทบต้นต่อปี"
          value={pctText(r.compound)}
          unit={null}
          tone={toneOf(r.compound)}
          hint={r.counted ? `สะสม ${r.counted} ปี ${pctText(r.cumulative)}` : 'ยังไม่ได้ใส่ผลตอบแทน'}
        />
      </div>

      <Section
        title="ผลตอบแทนรายปี"
        subtitle="ใส่ผลตอบแทนเป็นบาทหรือ % ก็ได้ อีกช่องคำนวณให้ · ขาดทุนหรือถอนเงินออกใส่ติดลบ"
      >
        {/* แถวเดียวกันแสดงเป็นการ์ดบนจอแคบ และเป็นตารางเมื่อกล่องกว้างพอ
            วัดจากความกว้างกล่อง ไม่ใช่จอ เพราะเมนูข้างกินที่ไปไม่เท่ากัน */}
        <div className="@container">
          <div className={`hidden border-b border-slate-200 pb-2 dark:border-slate-800 ${GRID}`}>
            {['ปี', 'ยอดยกมา', 'เงินลงทุนของปี', 'ผลตอบแทน (บาท)', 'ผลตอบแทน (%)', 'ยอดรวมสิ้นปี'].map((h, i) => (
              <span key={h} className={`text-xs font-semibold text-slate-500 dark:text-slate-400 ${i ? 'text-right' : ''}`}>
                {h}
              </span>
            ))}
          </div>

          <ul className="space-y-3 @3xl:space-y-0">
            {r.years.map((y, i) => (
              <YearRow
                key={y.id}
                row={y}
                isFirst={i === 0}
                usedYears={usedYears}
                thisYear={thisYear}
                onPatch={(fields) => patch(y.id, fields)}
                onRemove={() => remove(y.id)}
              />
            ))}
          </ul>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => addYear(lastYear + 1)} className="btn-primary">
            <Plus size={16} /> เพิ่มปี {lastYear + 1}
          </button>
          <button onClick={() => addYear(firstYear - 1)} className="btn-outline">
            <Plus size={16} /> เพิ่มปีก่อนหน้า {firstYear - 1}
          </button>
        </div>

        {r.gaps.length > 0 && (
          <p className="mt-3 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangle size={14} className="mt-px shrink-0" />
            ยังไม่มีปี {r.gaps.join(', ')} — ค่าเฉลี่ยและทบต้นนับเฉพาะปีที่กรอกไว้
          </p>
        )}

        <div className="mt-4 space-y-1 border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <p>ผลตอบแทน % = ผลตอบแทน ÷ (ยอดยกมา + เงินลงทุนของปี)</p>
          <p>เฉลี่ยต่อปี = เอา % ของทุกปีมาบวกกันแล้วหารจำนวนปี</p>
          <p>ทบต้นต่อปี = อัตราที่ถ้าได้เท่ากันทุกปี จะโตเท่ากับที่เกิดขึ้นจริง · ปีที่ยังไม่ใส่ผลตอบแทนไม่ถูกนับ</p>
        </div>
      </Section>
    </div>
  )
}

const GRID =
  '@3xl:grid @3xl:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_7rem_minmax(0,1.1fr)_2.25rem] @3xl:items-center @3xl:gap-3'

// ---------------------------------------------------------------------------

/**
 * ร่างที่กำลังแก้ + บันทึกให้เอง
 *
 * บันทึกตอนหยุดพิมพ์ ตอนออกจากหน้า/สลับแท็บ และตอนพับแอป — ไม่มีจังหวะที่
 * พิมพ์แล้วหาย และเขียนลงแคชพร้อมกัน เปิดกลับมาจึงไม่เห็นค่าเก่า
 */
function useReturnRows(settings) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const { mutateAsync } = useSetSetting()
  const toast = useToast()

  const [rows, setRows] = useState(() => readReturnRows(settings?.[SETTING_KEY]))
  const latest = useRef(rows)
  const dirty = useRef(false)

  const save = () => {
    if (!dirty.current) return
    dirty.current = false
    const value = JSON.stringify({ rows: latest.current })
    qc.setQueryData(['finance', user?.id], (old) =>
      old ? { ...old, settings: { ...old.settings, [SETTING_KEY]: value } } : old,
    )
    mutateAsync({ key: SETTING_KEY, value }).catch((e) => {
      dirty.current = true
      toast.error(`บันทึกผลตอบแทนไม่สำเร็จ: ${e.message}`)
    })
  }
  const saveRef = useRef(save)
  saveRef.current = save

  useEffect(() => {
    if (!dirty.current) return
    const t = setTimeout(() => saveRef.current(), SAVE_DELAY)
    return () => clearTimeout(t)
  }, [rows])

  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && saveRef.current()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      saveRef.current()
    }
  }, [])

  const update = useCallback((fn) => {
    dirty.current = true
    latest.current = fn(latest.current)
    setRows(latest.current)
  }, [])

  return { rows, update }
}

// ---------------------------------------------------------------------------

function YearRow({ row, isFirst, usedYears, thisYear, onPatch, onRemove }) {
  const years = useMemo(() => {
    const from = Math.max(thisYear + 5, row.year)
    const to = Math.min(thisYear - 40, row.year)
    const list = []
    for (let y = from; y >= to; y--) if (y === row.year || !usedYears.has(y)) list.push(y)
    return list
  }, [thisYear, row.year, usedYears])

  const gainColor =
    row.gain > 0 ? '!text-emerald-600 dark:!text-emerald-400' : row.gain < 0 ? '!text-rose-600 dark:!text-rose-400' : ''

  return (
    <li
      className={`relative grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800
        @3xl:rounded-none @3xl:border-0 @3xl:border-b @3xl:border-slate-100 @3xl:px-0 @3xl:py-2.5 @3xl:dark:border-slate-800/60 ${GRID}`}
    >
      <div className="col-span-2 pr-24 @3xl:col-span-1 @3xl:pr-0">
        <select
          className="input num w-auto !px-2 font-semibold @3xl:w-full"
          value={row.year}
          onChange={(e) => onPatch({ year: Number(e.target.value) })}
          aria-label="ปี"
        >
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      <Computed label="ยอดยกมา" value={isFirst ? '—' : fmtExact(row.opening, 2)} muted />

      <Cell label="เงินลงทุนของปี" className="col-span-2 @3xl:col-span-1">
        <AmountInput
          value={row.invested}
          onChange={(invested) => onPatch({ invested })}
          aria-label={`เงินลงทุนของปี ${row.year}`}
        />
      </Cell>

      <Cell label="ผลตอบแทน (บาท)">
        <AmountInput
          value={row.gain}
          onChange={(gain) => onPatch({ gain, rate: null })}
          className={gainColor}
          aria-label={`ผลตอบแทนปี ${row.year} เป็นบาท`}
        />
      </Cell>

      <Cell label="ผลตอบแทน (%)">
        <AmountInput
          value={row.rate === null ? null : row.rate * 100}
          onChange={(rate) => onPatch({ rate, gain: null })}
          className={gainColor}
          suffix="%"
          aria-label={`ผลตอบแทนปี ${row.year} เป็นเปอร์เซ็นต์`}
        />
      </Cell>

      <Computed label="ยอดรวมสิ้นปี" value={fmtExact(row.closing, 2)} />

      <div className="absolute top-3.5 right-2 @3xl:static">
        <ConfirmButton
          onConfirm={onRemove}
          confirmLabel="ลบ?"
          className="btn-ghost !px-2 text-xs !text-slate-400 hover:!text-rose-600"
        >
          <Trash2 size={15} aria-label={`ลบปี ${row.year}`} />
        </ConfirmButton>
      </div>
    </li>
  )
}

/** ช่องกรอก — จอแคบมีป้ายกำกับในตัว จอกว้างใช้หัวตารางแทน */
function Cell({ label, className = '', children }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <span className="mb-1 block text-xs text-slate-500 @3xl:hidden dark:text-slate-400">{label}</span>
      {children}
    </div>
  )
}

/** ตัวเลขที่ระบบคิดให้ ไม่ใช่ช่องกรอก */
function Computed({ label, value, muted }) {
  return (
    <div className="col-span-2 flex min-w-0 items-baseline justify-between gap-2 @3xl:col-span-1 @3xl:block @3xl:text-right">
      <span className="text-xs text-slate-500 @3xl:hidden dark:text-slate-400">{label}</span>
      <span
        className={`num text-sm break-all ${
          muted ? 'text-slate-500 dark:text-slate-400' : 'font-semibold text-slate-900 dark:text-slate-50'
        }`}
      >
        {value}
      </span>
    </div>
  )
}

/**
 * ช่องตัวเลขที่แยก "ยังไม่กรอก" ออกจาก "ศูนย์" และใส่ติดลบได้บนมือถือ
 *
 * แป้นตัวเลขของ iPhone ไม่มีเครื่องหมายลบ จึงมีปุ่ม ± โผล่ตอนกำลังพิมพ์
 * ส่งค่าเฉพาะตอนพิมพ์ ไม่ส่งตอน blur — แค่แตะผ่านช่องที่ระบบคำนวณให้
 * ต้องไม่กลายเป็นการกรอกทับด้วยค่าที่ปัดเศษแล้ว
 */
function AmountInput({ value, onChange, suffix, className = '', ...props }) {
  const [text, setText] = useState('')
  const [focused, setFocused] = useState(false)
  const ref = useRef(null)

  // ตอนโฟกัสค่าในช่องเปลี่ยนจาก 100,000 เป็น 100000 ทำให้ส่วนที่เลือกไว้หลุด
  // เลือกใหม่ทันทีก่อนวาดจอ ตัวที่พิมพ์ถัดมาจึงทับของเดิมเสมอ ไม่ต่อท้าย
  useLayoutEffect(() => {
    if (focused) ref.current?.select()
  }, [focused])

  const type = (next) => {
    setText(next)
    onChange(parseAmount(next))
  }

  return (
    <div className="relative">
      <input
        {...props}
        ref={ref}
        inputMode="decimal"
        placeholder="0"
        className={`input num text-right ${suffix ? '!pr-7' : ''} ${focused ? '!pl-10' : ''} ${className}`}
        value={focused ? text : fmtExact(value, 2)}
        onFocus={(e) => {
          setText(value === null || value === undefined ? '' : String(Math.round(value * 100) / 100))
          setFocused(true)
          const el = e.target
          // เลือกซ้ำหลังเมาส์วางเคอร์เซอร์เสร็จ
          // select() ดึงโฟกัสกลับมาด้วย — ถ้าย้ายไปช่องอื่นแล้วต้องไม่เรียก ไม่งั้นสองช่องแย่งกันไม่จบ
          requestAnimationFrame(() => document.activeElement === el && el.select())
        }}
        onChange={(e) => type(e.target.value.replace(/−/g, '-').replace(/[^\d.,-]/g, ''))}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {suffix && (
        <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-slate-400">{suffix}</span>
      )}
      {focused && (
        <button
          type="button"
          tabIndex={-1}
          // กันช่องหลุดโฟกัส ไม่งั้นแป้นพิมพ์ยุบและปุ่มหายก่อนกดติด
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => type(text.startsWith('-') ? text.slice(1) : `-${text}`)}
          className="absolute top-1/2 left-1 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-base text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label="สลับบวกลบ"
        >
          ±
        </button>
      )}
    </div>
  )
}
