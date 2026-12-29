import { useEffect } from 'react'
import { X, ChevronLeft, ChevronRight } from 'lucide-react'

/** ดูรูปเต็มจอ — ปิดด้วย Esc หรือแตะพื้นหลัง เลื่อนด้วยลูกศร */
export default function Lightbox({ index, paths, urls, onClose, onMove }) {
  useEffect(() => {
    if (index === null) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft') onMove(-1)
      else if (e.key === 'ArrowRight') onMove(1)
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [index, onClose, onMove])

  if (index === null) return null
  const url = urls[paths[index]]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4">
      <button className="absolute inset-0 cursor-zoom-out" onClick={onClose} aria-label="ปิด" />

      {url && (
        <img
          src={url}
          alt=""
          className="animate-in relative max-h-full max-w-full rounded-xl object-contain shadow-2xl"
        />
      )}

      <button
        onClick={onClose}
        className="absolute top-4 right-4 grid size-10 cursor-pointer place-items-center rounded-xl bg-white/15 text-white backdrop-blur transition active:scale-90"
        aria-label="ปิด"
      >
        <X size={20} />
      </button>

      {paths.length > 1 && (
        <>
          <button
            onClick={() => onMove(-1)}
            className="absolute left-2 grid size-11 cursor-pointer place-items-center rounded-full bg-white/15 text-white backdrop-blur transition active:scale-90 sm:left-4"
            aria-label="รูปก่อนหน้า"
          >
            <ChevronLeft size={22} />
          </button>
          <button
            onClick={() => onMove(1)}
            className="absolute right-2 grid size-11 cursor-pointer place-items-center rounded-full bg-white/15 text-white backdrop-blur transition active:scale-90 sm:right-4"
            aria-label="รูปถัดไป"
          >
            <ChevronRight size={22} />
          </button>
          <span className="num absolute bottom-4 rounded-lg bg-white/15 px-3 py-1 text-sm text-white backdrop-blur">
            {index + 1} / {paths.length}
          </span>
        </>
      )}
    </div>
  )
}
