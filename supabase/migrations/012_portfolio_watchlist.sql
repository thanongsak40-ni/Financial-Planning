-- ============================================================================
--  Migration 012 — พอร์ตแบบรายชื่อหุ้น + หุ้นที่อยากซื้อ + แนบรูป
--
--  หน้าพอร์ตไม่ต้องกรอกมูลค่าหรือราคาล่าสุดแล้ว เหลือแค่รายชื่อ
--  - status  : 'holding' = ถืออยู่ · 'watchlist' = อยากซื้อ
--  - note    : บันทึกสั้น ๆ เช่น เหตุผลที่ซื้อ / ราคาที่อยากได้
--  - images  : path รูปในถังเก็บไฟล์ 'vision' (โฟลเดอร์ <user_id>/ เดียวกับ
--              หน้าชีวิตหลังอิสรภาพ สิทธิ์เดิมครอบคลุมอยู่แล้ว ไม่ต้องสร้างถังใหม่)
--
--  คอลัมน์ราคาเดิม (cost, market_value, units, last_price) ยังเก็บไว้ ไม่ลบข้อมูล
--
--  รันซ้ำได้ปลอดภัย
--  วิธีใช้: Supabase Dashboard → SQL Editor → วางทั้งไฟล์ → Run
-- ============================================================================

alter table public.portfolio
  add column if not exists status text not null default 'holding'
    check (status in ('holding', 'watchlist')),
  add column if not exists note   text,
  add column if not exists images text[] not null default '{}';
