import { useMemo, useState, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus, Pencil, TrendingUp, Trash2, ImagePlus, Loader2, X, Star, ShoppingCart, Images } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useFinanceData, useUpsertRow, useDeleteRow } from '../hooks/useData'
import { useToast } from '../components/Toast'
import { PageHeader, Spinner, ErrorBox, Section, Empty, Modal, Field, ConfirmButton, Tabs } from '../components/ui'
import Lightbox from '../components/Lightbox'
import YearlyReturns from '../components/YearlyReturns'
import { newId, shrinkImage } from '../lib/retire'

/**
 * พอร์ตลงทุน — ผลตอบแทนรายปี รายชื่อหุ้นที่ถืออยู่ และหุ้นที่อยากซื้อ
 *
 * ผลตอบแทนกรอกเป็นยอดรวมทั้งพอร์ตต่อปี (components/YearlyReturns.jsx)
 * ส่วนหุ้นรายตัวไม่มีการกรอกมูลค่าหรือราคา มีแค่ชื่อ กลุ่ม บันทึก และรูป
 * รูปเก็บในถัง 'vision' โฟลเดอร์ <user_id>/ (ถังเดียวกับหน้าชีวิตหลังอิสรภาพ
 * สิทธิ์เดิมครอบคลุมอยู่แล้ว และปุ่มลบข้อมูลทั้งหมดก็ลบรูปพวกนี้ไปด้วย)
 */

const BUCKET = 'vision'

const STATUS = {
  holding: { label: 'ถืออยู่', empty: 'ยังไม่มีหุ้นที่ถืออยู่', hint: 'เพิ่มชื่อหุ้น กองทุน หรือคริปโตที่ถืออยู่ แนบรูปหน้าจอโบรกเกอร์หรือกราฟไว้ดูได้' },
  watchlist: { label: 'อยากซื้อ', empty: 'ยังไม่มีหุ้นที่อยากซื้อ', hint: 'จดชื่อหุ้นที่สนใจไว้ พร้อมเหตุผลหรือราคาที่อยากได้ ซื้อแล้วกดย้ายไป "ถืออยู่" ได้ทันที' },
}

const statusOf = (p) => (p.status === 'watchlist' ? 'watchlist' : 'holding')
const imagesOf = (p) => (Array.isArray(p.images) ? p.images : [])

/** ข้อความผิดพลาดจากฐานข้อมูลที่ยังไม่ได้รัน migration 012 → บอกให้ตรง */
function explain(e) {
  if (/status|images|note/.test(e.message) && /column|schema cache/i.test(e.message)) {
    return 'ฐานข้อมูลยังไม่รองรับ — ต้องรัน supabase/migrations/012_portfolio_watchlist.sql ใน Supabase ก่อน'
  }
  return e.message
}

export default function Portfolio() {
  const { user } = useAuth()
  const { data, isLoading, error, refetch } = useFinanceData()
  const upsert = useUpsertRow('portfolio')
  const del = useDeleteRow('portfolio')
  const toast = useToast()

  const [tab, setTab] = useState('returns')
  const [editing, setEditing] = useState(null)
  const [viewer, setViewer] = useState(null) // { paths, index }

  const items = useMemo(
    () => [...(data?.portfolio ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'th')),
    [data],
  )
  const catName = useMemo(
    () => Object.fromEntries((data?.categories ?? []).map((c) => [c.id, c.name])),
    [data],
  )
  const investCats = (data?.categories ?? []).filter((c) => c.section === 'saving' && c.is_investment && c.active)

  const allPaths = items.flatMap(imagesOf)
  const urls = useSignedUrls(user?.id, allPaths)

  if (isLoading) return <Spinner />
  if (error) return <ErrorBox error={error} onRetry={refetch} />

  const counts = {
    holding: items.filter((p) => statusOf(p) === 'holding').length,
    watchlist: items.filter((p) => statusOf(p) === 'watchlist').length,
  }
  const shown = items.filter((p) => statusOf(p) === tab)

  const save = (fields, id, onDone) =>
    upsert.mutate({ id, ...fields, updated_at: new Date().toISOString() }, {
      onSuccess: () => onDone?.(),
      onError: (e) => toast.error(explain(e)),
    })

  const markBought = (p) =>
    save({ status: 'holding' }, p.id, () => toast.success(`ย้าย ${p.name} ไป "ถืออยู่" แล้ว`))

  return (
    <>
      <PageHeader title="พอร์ตลงทุน" subtitle="ผลตอบแทนรายปีของทั้งพอร์ต และรายชื่อหุ้นที่ถืออยู่กับที่อยากซื้อ">
        {tab !== 'returns' && (
          <button onClick={() => setEditing({ status: tab })} className="btn-primary">
            <Plus size={16} /> เพิ่มหุ้น
          </button>
        )}
      </PageHeader>

      <div className="space-y-4">
        <div className="max-w-full overflow-x-auto">
          <Tabs
            value={tab}
            onChange={setTab}
            options={[
              { value: 'returns', label: 'ผลตอบแทน' },
              { value: 'holding', label: `ถืออยู่ (${counts.holding})` },
              { value: 'watchlist', label: `อยากซื้อ (${counts.watchlist})` },
            ]}
          />
        </div>

        {tab === 'returns' ? (
          <YearlyReturns settings={data.settings} />
        ) : shown.length === 0 ? (
          <Section>
            <Empty
              icon={tab === 'holding' ? TrendingUp : ShoppingCart}
              title={STATUS[tab].empty}
              hint={STATUS[tab].hint}
              action={
                <button onClick={() => setEditing({ status: tab })} className="btn-primary">
                  <Plus size={16} /> เพิ่มหุ้น{tab === 'watchlist' ? 'ที่อยากซื้อ' : ''}
                </button>
              }
            />
          </Section>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((p) => (
              <StockCard
                key={p.id}
                item={p}
                group={catName[p.category_id]}
                urls={urls}
                onEdit={() => setEditing(p)}
                onView={(index) => setViewer({ paths: imagesOf(p), index })}
                onBought={tab === 'watchlist' ? () => markBought(p) : null}
              />
            ))}
          </ul>
        )}
      </div>

      <StockModal
        state={editing}
        userId={user?.id}
        categories={investCats}
        urls={urls}
        saving={upsert.isPending}
        onClose={() => setEditing(null)}
        onSave={(fields, id, removedImages) =>
          save(fields, id, () => {
            if (removedImages.length) supabase.storage.from(BUCKET).remove(removedImages)
            toast.success(id ? 'แก้ไขแล้ว' : 'เพิ่มแล้ว')
            if (fields.status !== tab) setTab(fields.status)
            setEditing(null)
          })
        }
        onDelete={(item) =>
          del.mutate({ id: item.id }, {
            onSuccess: () => {
              const imgs = imagesOf(item)
              if (imgs.length) supabase.storage.from(BUCKET).remove(imgs)
              toast.success('ลบแล้ว')
              setEditing(null)
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />

      <Lightbox
        index={viewer?.index ?? null}
        paths={viewer?.paths ?? []}
        urls={urls}
        onClose={() => setViewer(null)}
        onMove={(d) =>
          setViewer((v) => (v ? { ...v, index: (v.index + d + v.paths.length) % v.paths.length } : v))
        }
      />
    </>
  )
}

// ---------------------------------------------------------------------------

/** ลิงก์รูปมีอายุจำกัด จึงขอใหม่ทุกครั้งที่ชุดรูปเปลี่ยนหรือเปิดหน้าใหม่ */
function useSignedUrls(userId, paths) {
  const { data = {} } = useQuery({
    queryKey: ['portfolio-urls', userId, paths.join('|')],
    enabled: Boolean(userId) && paths.length > 0,
    staleTime: 50 * 60 * 1000,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { data: signed, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)
      if (error) return {}
      return Object.fromEntries(signed.filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]))
    },
  })
  return data
}

function StockCard({ item, group, urls, onEdit, onView, onBought }) {
  const imgs = imagesOf(item)
  const cover = imgs[0] && urls[imgs[0]]

  return (
    <li className="card flex flex-col overflow-hidden">
      {imgs.length > 0 ? (
        <button onClick={() => onView(0)} className="group relative block aspect-[16/10] cursor-zoom-in bg-slate-100 dark:bg-slate-800">
          {cover ? (
            <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
          ) : (
            <span className="grid h-full place-items-center"><Loader2 size={18} className="animate-spin text-slate-400" /></span>
          )}
          {imgs.length > 1 && (
            <span className="num absolute right-2 bottom-2 flex items-center gap-1 rounded-md bg-slate-950/60 px-1.5 py-0.5 text-xs text-white backdrop-blur">
              <Images size={12} /> {imgs.length}
            </span>
          )}
        </button>
      ) : null}

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start gap-2">
          {imgs.length === 0 && (
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-indigo-50 text-sm font-bold text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              {item.name.slice(0, 2).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold">{item.name}</p>
            {group && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{group}</p>}
          </div>
          <button onClick={onEdit} className="btn-ghost -mt-1 -mr-2 !p-2" aria-label={`แก้ไข ${item.name}`}>
            <Pencil size={15} />
          </button>
        </div>

        {item.note && (
          <p className="mt-2 line-clamp-4 text-sm whitespace-pre-line text-slate-600 dark:text-slate-300">{item.note}</p>
        )}

        {onBought && (
          <div className="mt-auto pt-3">
            <button onClick={onBought} className="btn-outline w-full justify-center text-sm">
              <ShoppingCart size={14} /> ซื้อแล้ว — ย้ายไปถืออยู่
            </button>
          </div>
        )}
      </div>
    </li>
  )
}

// ---------------------------------------------------------------------------

function StockModal({ state, userId, categories, urls, saving, onClose, onSave, onDelete }) {
  const [form, setForm] = useState({ name: '', status: 'holding', category_id: '', note: '', images: [] })
  const [uploading, setUploading] = useState(false)
  const [localUrls, setLocalUrls] = useState({}) // พรีวิวรูปที่เพิ่งอัปโหลด ก่อนได้ลิงก์จริง
  const original = useRef([])
  const last = useRef(null)
  const fileRef = useRef(null)
  const toast = useToast()

  if (state && state !== last.current) {
    last.current = state
    original.current = imagesOf(state)
    setForm({
      name: state.name ?? '',
      status: statusOf(state),
      category_id: state.category_id ?? '',
      note: state.note ?? '',
      images: imagesOf(state),
    })
    setLocalUrls({})
  }
  if (!state) {
    last.current = null
    return null
  }

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const urlOf = (p) => localUrls[p] ?? urls[p]

  /** รูปที่อัปโหลดในรอบนี้แต่ไม่ได้บันทึก → ลบทิ้ง ไม่ให้ค้างในที่เก็บ */
  const close = () => {
    const unsaved = form.images.filter((p) => !original.current.includes(p))
    if (unsaved.length) supabase.storage.from(BUCKET).remove(unsaved)
    onClose()
  }

  async function addImages(files) {
    if (!files?.length || !userId) return
    setUploading(true)
    try {
      const added = []
      const previews = {}
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue
        const { blob, ext, type } = await shrinkImage(file)
        // เก็บไว้ชั้นเดียวในโฟลเดอร์ผู้ใช้ — ปุ่มลบข้อมูลทั้งหมดไล่ลบได้ครบ
        const path = `${userId}/stock-${newId('img')}.${ext}`
        const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: type })
        if (error) throw new Error(/bucket not found/i.test(error.message) ? 'ยังไม่ได้เปิดใช้งานที่เก็บรูป (migration 010)' : error.message)
        added.push(path)
        previews[path] = URL.createObjectURL(blob)
      }
      if (added.length) {
        setForm((f) => ({ ...f, images: [...f.images, ...added] }))
        setLocalUrls((u) => ({ ...u, ...previews }))
      }
    } catch (e) {
      toast.error(e.message)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removeImage = (path) => {
    set('images', form.images.filter((p) => p !== path))
    // อัปโหลดในรอบนี้ → ลบได้ทันที · รูปเดิม → ลบตอนกดบันทึก (เผื่อกดยกเลิก)
    if (!original.current.includes(path)) supabase.storage.from(BUCKET).remove([path])
  }

  const makeCover = (path) => set('images', [path, ...form.images.filter((p) => p !== path)])

  const submit = () => {
    if (!form.name.trim() || uploading) return
    const removed = original.current.filter((p) => !form.images.includes(p))
    onSave(
      {
        name: form.name.trim(),
        status: form.status,
        category_id: form.category_id || null,
        note: form.note.trim() || null,
        images: form.images,
      },
      state.id,
      removed,
    )
  }

  return (
    <Modal
      open
      onClose={close}
      title={state.id ? `แก้ไข ${state.name}` : 'เพิ่มหุ้น'}
      footer={
        <>
          {state.id && (
            <ConfirmButton onConfirm={() => onDelete(state)} className="btn-ghost mr-auto !text-rose-600 dark:!text-rose-400">
              <Trash2 size={15} /> ลบ
            </ConfirmButton>
          )}
          <button onClick={close} className="btn-ghost">ยกเลิก</button>
          <button onClick={submit} disabled={!form.name.trim() || uploading || saving} className="btn-primary">
            {saving && <Loader2 size={16} className="animate-spin" />}
            บันทึก
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="ชื่อหุ้น / กองทุน">
          <input
            autoFocus
            className="input"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="เช่น KBANK, SCBGOLD, Bitcoin"
          />
        </Field>

        <Field label="สถานะ">
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(STATUS).map(([v, s]) => (
              <button
                key={v}
                type="button"
                onClick={() => set('status', v)}
                className={`cursor-pointer rounded-lg border-2 px-3 py-2 text-sm font-medium transition ${
                  form.status === v
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </Field>

        {categories.length > 0 && (
          <Field label="กลุ่ม (ไม่บังคับ)">
            <select className="input" value={form.category_id} onChange={(e) => set('category_id', e.target.value)}>
              <option value="">— ไม่ระบุ —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
        )}

        <Field label="บันทึก (ไม่บังคับ)">
          <textarea
            className="input min-h-24"
            value={form.note}
            onChange={(e) => set('note', e.target.value)}
            placeholder={form.status === 'watchlist' ? 'เช่น รอราคาต่ำกว่า 150 · ปันผลดี' : 'เช่น ซื้อเพราะ… · ถือยาว'}
          />
        </Field>

        <Field label="รูปภาพ" hint="รูปแรกจะใช้เป็นภาพหน้าปก · แตะดาวเพื่อเปลี่ยนภาพหน้าปก">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {form.images.map((p, i) => (
              <div key={p} className="group relative aspect-square overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                {urlOf(p) ? (
                  <img src={urlOf(p)} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="grid h-full place-items-center"><Loader2 size={16} className="animate-spin text-slate-400" /></span>
                )}
                <button
                  type="button"
                  onClick={() => removeImage(p)}
                  className="absolute top-1 right-1 grid size-7 cursor-pointer place-items-center rounded-md bg-slate-950/60 text-white backdrop-blur"
                  aria-label="ลบรูป"
                >
                  <X size={14} />
                </button>
                {i > 0 ? (
                  <button
                    type="button"
                    onClick={() => makeCover(p)}
                    className="absolute bottom-1 left-1 grid size-7 cursor-pointer place-items-center rounded-md bg-slate-950/60 text-white backdrop-blur"
                    aria-label="ใช้เป็นภาพหน้าปก"
                  >
                    <Star size={13} />
                  </button>
                ) : (
                  <span className="absolute bottom-1 left-1 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-medium text-white">ปก</span>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="grid aspect-square cursor-pointer place-items-center rounded-lg border-2 border-dashed border-slate-300 text-slate-400 transition hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700"
            >
              {uploading ? <Loader2 size={20} className="animate-spin" /> : (
                <span className="flex flex-col items-center gap-1 text-xs"><ImagePlus size={20} /> เพิ่มรูป</span>
              )}
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => addImages([...e.target.files])}
          />
        </Field>
      </div>
    </Modal>
  )
}
