import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Rocket, Settings as SettingsIcon, CheckCircle2, AlertTriangle, Flag, Landmark } from 'lucide-react'
import { useFinanceData } from '../hooks/useData'
import { PageHeader, Spinner, ErrorBox, Section, Empty, StatCard, ProgressBar } from '../components/ui'
import { ChartCard, TrendLines, DataTable } from '../components/charts'
import { useChartColors } from '../lib/chartTheme'
import { milestone, savingsAccum, totalAccum, balanceSheet, netWorthGoal, plannedSavings } from '../lib/calc'
import { fmt0, fmtPct, fmtDuration } from '../lib/format'

export default function Milestone() {
  const { data, isLoading, error, refetch } = useFinanceData()
  const colors = useChartColors()

  const m = useMemo(
    () => (data ? milestone(data.profile, data.categories, data.entries, data.carryOver) : null),
    [data],
  )

  // ความมั่งคั่งสุทธิ ณ ตอนนี้ — คิดแบบเดียวกับหน้าความมั่งคั่งสุทธิ (ปีปัจจุบัน)
  const nw = useMemo(() => {
    if (!data) return null
    const accum = savingsAccum(new Date().getFullYear(), data.categories, data.entries, data.carryOver)
    const bs = balanceSheet(data.assets ?? [], data.portfolio ?? [], totalAccum(accum))
    const ty = Number(data.profile?.net_worth_target_year)
    const planned = ty ? plannedSavings(data.categories, data.entries, ty) : 0
    return { netWorth: bs.netWorth, goal: netWorthGoal(data.profile, bs.netWorth, new Date(), planned) }
  }, [data])

  if (isLoading) return <Spinner />
  if (error) return <ErrorBox error={error} onRetry={refetch} />

  if (!m?.configured) {
    return (
      <>
        <PageHeader title="เส้นทางสู่เป้าหมาย" />
        <Section>
          <Empty
            icon={Rocket}
            title="ยังไม่ได้ตั้งเป้าหมายระยะยาว"
            hint="บอกจำนวนเงินที่ตั้งใจจะมี และอยากมีให้ได้ภายในปีไหน แล้วระบบจะคำนวณให้ว่าต้องออมเดือนละเท่าไร และตอนนี้กำลังไปถูกทางหรือไม่"
            action={
              <Link to="/settings" className="btn-primary">
                <SettingsIcon size={16} /> ตั้งเป้าหมาย
              </Link>
            }
          />
        </Section>
        <div className="mt-5"><NetWorthGoalCard nw={nw} /></div>
      </>
    )
  }

  if (m.expired) {
    return (
      <>
        <PageHeader title="เส้นทางสู่เป้าหมาย" />
        <Section>
          <Empty
            icon={Flag}
            title="เลยวันเป้าหมายมาแล้ว"
            hint={`เป้าหมายเดิมกำหนดไว้ภายในปี ${m.goalDate.getFullYear()} — ตั้งเป้าหมายใหม่เพื่อวางแผนช่วงถัดไป`}
            action={<Link to="/settings" className="btn-primary"><SettingsIcon size={16} /> ตั้งเป้าใหม่</Link>}
          />
        </Section>
        <div className="mt-5"><NetWorthGoalCard nw={nw} /></div>
      </>
    )
  }

  const chartData = m.series.map((s) => ({
    label: s.label,
    actual: s.actual,
    projected: s.projected,
    required: s.required,
  }))

  return (
    <>
      <PageHeader
        title="เส้นทางสู่เป้าหมาย"
        subtitle={`เป้าหมาย ${fmt0(m.target)} บาท ภายในปี ${m.goal.year}${m.ageAtGoal ? ` (อายุ ${m.ageAtGoal} ปี)` : ''}`}
      >
        <Link to="/settings" className="btn-outline">
          <SettingsIcon size={16} /> แก้เป้าหมาย
        </Link>
      </PageHeader>

      <div className="space-y-5">
        {/* ---------- สรุปสถานะ ---------- */}
        <div
          className={`card-pad border-2 ${
            m.onTrack
              ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30'
              : 'border-amber-300 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/30'
          }`}
        >
          <div className="flex flex-wrap items-start gap-4">
            {m.onTrack ? (
              <CheckCircle2 size={30} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle size={30} className="shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <div className="min-w-0 flex-1">
              <h2 className={`text-lg font-bold ${m.onTrack ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>
                {m.onTrack ? 'กำลังไปถูกทาง' : 'ยังไปไม่ถึงเป้า ถ้าออมเท่าเดิม'}
              </h2>
              <p className={`mt-1 text-sm ${m.onTrack ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                ตามตัวเลขที่กรอกไว้ ถึงวันเป้าหมายจะมีเงินสะสม{' '}
                <strong className="num">{fmt0(m.projectedFinal)}</strong> บาท{' '}
                {m.onTrack ? (
                  <>เกินเป้าหมายอยู่ <strong className="num">{fmt0(-m.gap)}</strong> บาท</>
                ) : (
                  <>ยังขาดอีก <strong className="num">{fmt0(m.gap)}</strong> บาท</>
                )}
              </p>
              {!m.onTrack && (
                <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
                  ถ้าจะไปให้ถึง ต้องออมเพิ่มอีกเดือนละประมาณ{' '}
                  <strong className="num">{fmt0(m.gap / Math.max(1, m.monthsLeft))}</strong> บาท
                  จากที่วางแผนไว้ตอนนี้
                </p>
              )}
            </div>
          </div>

          <div className="mt-4">
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-400">ความคืบหน้า</span>
              <span className="font-semibold">{fmtPct(m.progress)}</span>
            </div>
            <ProgressBar value={m.currentAccum} max={m.target} tone={m.onTrack ? 'income' : 'brand'} showPct={false} height="h-3" />
            <div className="num mt-1.5 flex justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{fmt0(m.currentAccum)}</span>
              <span>{fmt0(m.target)}</span>
            </div>
          </div>
        </div>

        {/* ---------- ตัวเลขสำคัญ ---------- */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="สะสมแล้วตอนนี้" value={m.currentAccum} tone="saving" />
          <StatCard label="ยังขาดอีก" value={m.needRemain} tone={m.needRemain > 0 ? 'expense' : 'income'} />
          <StatCard label="เหลือเวลา" value={fmtDuration(m.monthsLeft)} unit="" tone="neutral" hint={`${m.monthsLeft} เดือน`} />
          <StatCard
            label="ต้องออมเดือนละ"
            value={m.needPerMonth}
            tone="brand"
            hint="เฉลี่ยเท่ากันทุกเดือนจากนี้"
          />
        </div>

        {/* ---------- เป้าหมายความมั่งคั่งสุทธิ ---------- */}
        <NetWorthGoalCard nw={nw} />

        {/* ---------- กราฟเส้นทาง ---------- */}
        <ChartCard
          title="เส้นทางเงินสะสม"
          subtitle="เส้นทึบ = เกิดขึ้นจริงแล้ว · เส้นประเทา = ตามที่กรอกล่วงหน้า · เส้นประม่วง = ต้องออมเท่านี้ถึงจะทัน"
          height={360}
          table={
            <DataTable
              columns={[
                { key: 'label', label: 'เดือน' },
                { key: 'a', label: 'สะสมจริง', align: 'right', render: (r) => (r.actual === null ? '—' : fmt0(r.actual)) },
                { key: 'p', label: 'คาดการณ์', align: 'right', render: (r) => fmt0(r.projected) },
                { key: 'r', label: 'ควรจะมี', align: 'right', render: (r) => fmt0(r.required) },
                {
                  key: 'd', label: 'ต่าง', align: 'right',
                  render: (r) => {
                    const v = (r.actual ?? r.projected) - r.required
                    return (
                      <span className={v >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                        {fmt0(v)}
                      </span>
                    )
                  },
                },
              ]}
              rows={chartData.map((c) => ({ ...c, key: c.label }))}
            />
          }
        >
          <TrendLines
            data={chartData}
            height={360}
            series={[
              { key: 'actual', name: 'สะสมจริง', color: colors.section.saving },
              { key: 'projected', name: 'ตามที่กรอกไว้', color: colors.chrome.axis, dashed: true },
              { key: 'required', name: 'เส้นที่ต้องไปให้ถึง', color: colors.categorical[6], dashed: true },
            ]}
            refLines={[{ y: m.target, label: `เป้าหมาย ${fmt0(m.target)}`, color: colors.status.good }]}
          />
        </ChartCard>

      </div>
    </>
  )
}

/** การ์ดเป้าหมายความมั่งคั่งสุทธิ (สินทรัพย์ทั้งหมด − หนี้สิน) ตั้งค่าได้ที่หน้าตั้งค่า */
function NetWorthGoalCard({ nw }) {
  if (!nw) return null
  const { netWorth, goal } = nw

  if (!goal.configured || goal.expired) {
    return (
      <div className="card-pad flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Landmark size={20} className="mt-0.5 shrink-0 text-emerald-500" />
          <div>
            <p className="font-semibold">เป้าหมายความมั่งคั่งสุทธิ</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {goal.expired
                ? `เป้าเดิมกำหนดไว้ภายในปี ${goal.targetYear} ซึ่งผ่านมาแล้ว — ตั้งเป้าใหม่ได้ที่หน้าตั้งค่า`
                : 'ยังไม่ได้ตั้ง — นับสินทรัพย์ทุกอย่าง (รวมบ้าน ที่ดิน) แล้วหักหนี้สินออก'}
            </p>
          </div>
        </div>
        <Link to="/settings" className="btn-outline">
          <SettingsIcon size={16} /> ตั้งเป้าหมาย
        </Link>
      </div>
    )
  }

  const ok = goal.onTrack
  return (
    <div
      className={`card-pad border-2 ${
        ok
          ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30'
          : 'border-amber-300 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/30'
      }`}
    >
      <div className="flex flex-wrap items-start gap-4">
        <Landmark size={30} className={`shrink-0 ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`} />
        <div className="min-w-0 flex-1">
          <Link to="/balance" className="text-sm font-semibold text-slate-600 hover:underline dark:text-slate-300">
            เป้าหมายความมั่งคั่งสุทธิ {fmt0(goal.target)} บาท ภายในปี {goal.targetYear}
          </Link>
          <h2 className={`mt-0.5 text-lg font-bold ${ok ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>
            {goal.reached ? 'ถึงเป้าแล้ว' : ok ? 'กำลังไปถูกทาง' : 'ยังไปไม่ถึงเป้า ถ้าออมเท่าเดิม'}
          </h2>
          <p className={`mt-1 text-sm ${ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
            ตามตัวเลขที่กรอกไว้ ถึงสิ้นปี {goal.targetYear} จะมีความมั่งคั่งสุทธิ{' '}
            <strong className="num">{fmt0(goal.projectedFinal)}</strong> บาท{' '}
            {ok ? (
              <>เกินเป้าหมายอยู่ <strong className="num">{fmt0(-goal.gap)}</strong> บาท</>
            ) : (
              <>ยังขาดอีก <strong className="num">{fmt0(goal.gap)}</strong> บาท</>
            )}
          </p>
          {!ok && (
            <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
              ถ้าจะไปให้ถึง ต้องออมเพิ่มอีกเดือนละประมาณ{' '}
              <strong className="num">{fmt0(goal.extraPerMonth)}</strong> บาท
              จากที่วางแผนไว้ตอนนี้ (เหลือเวลา {fmtDuration(goal.monthsLeft)})
            </p>
          )}
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-baseline justify-between text-sm">
          <span className="text-slate-600 dark:text-slate-400">ความคืบหน้า</span>
          <span className="font-semibold">{fmtPct(goal.progress)}</span>
        </div>
        <ProgressBar value={Math.max(0, netWorth)} max={goal.target} tone={ok ? 'income' : 'brand'} showPct={false} height="h-3" />
        <div className="num mt-1.5 flex justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{fmt0(netWorth)}</span>
          <span>{fmt0(goal.target)}</span>
        </div>
      </div>
    </div>
  )
}
