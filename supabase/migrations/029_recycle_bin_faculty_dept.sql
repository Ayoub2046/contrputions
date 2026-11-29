-- Migration: 029_recycle_bin_faculty_dept.sql
-- Enables faculty and department soft-deletion into the recycle bin

DO $$
BEGIN
  ALTER TABLE public.recycle_bin DROP CONSTRAINT IF EXISTS recycle_bin_item_type_check;
  ALTER TABLE public.recycle_bin ADD CONSTRAINT recycle_bin_item_type_check 
    CHECK (item_type IN ('contribution', 'expense', 'student', 'class', 'faculty', 'department'));
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
