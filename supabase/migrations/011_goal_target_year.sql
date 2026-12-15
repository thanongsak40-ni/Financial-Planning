-- ============================================================================
--  Migration 011 — เป้าหมายระยะยาวแบบ "ภายในปี" แทน "ตอนอายุ"
--
--  เพิ่มคอลัมน์ target_year ใน profiles แล้วแปลงค่าเดิม (วันเกิด + อายุเป้าหมาย)
--  เป็นปีให้อัตโนมัติ ของเดิมจึงไม่หาย คอลัมน์ target_age ยังเก็บไว้เผื่ออ้างอิง
--  แต่แอปจะใช้ target_year เป็นหลัก
--
--  รันซ้ำได้ปลอดภัย
--  วิธีใช้: Supabase Dashboard → SQL Editor → วางทั้งไฟล์ → Run
-- ============================================================================

alter table public.profiles
  add column if not exists target_year int
    check (target_year is null or target_year between 1900 and 2200);

update public.profiles
   set target_year = extract(year from birth_date)::int + target_age
 where target_year is null
   and birth_date is not null
   and target_age is not null;
