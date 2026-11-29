-- Migration 028: Faculty, Department & Financial Management System
-- LOCAL ONLY — DO NOT RUN ON PRODUCTION WITHOUT OWNER APPROVAL
--
-- Adds:
--   * faculties table
--   * departments table (FK → faculties)
--   * faculty_finance_managers table (1:1 faculty ↔ manager profile)
--   * class_finance_managers table  (1:1 class  ↔ manager profile)
--   * profiles.faculty_id, profiles.department_id
--   * classes.faculty_id, classes.batch
--   * Two new enum values: faculty_finance_manager, class_finance_manager
--   * RLS policies for all new tables
--   * Helper RPCs for dashboard queries

-- ─── 1. New user_role enum values ─────────────────────────────────────────────
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'faculty_finance_manager';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'class_finance_manager';

-- ─── 2. Faculties ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.faculties (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT        NOT NULL,
  description     TEXT,
  office_location TEXT,
  contact_email   TEXT,
  contact_phone   TEXT,
  dean_name       TEXT,
  status          TEXT        NOT NULL DEFAULT 'active'
                              CHECK (status IN ('active','inactive')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by      UUID        REFERENCES auth.users(id) ON DELETE SET NULL
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='faculties' AND column_name='office_location'
  ) THEN
    ALTER TABLE public.faculties ADD COLUMN office_location TEXT;
    ALTER TABLE public.faculties ADD COLUMN contact_email TEXT;
    ALTER TABLE public.faculties ADD COLUMN contact_phone TEXT;
    ALTER TABLE public.faculties ADD COLUMN dean_name TEXT;
  END IF;
END $$;

-- ─── 3. Departments ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.departments (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id  UUID        NOT NULL REFERENCES public.faculties(id) ON DELETE RESTRICT,
  name        TEXT        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'active'
                          CHECK (status IN ('active','inactive')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  UUID        REFERENCES auth.users(id) ON DELETE SET NULL
);

-- ─── 4. Extend profiles (safe — IF NOT EXISTS equivalent via DO block) ────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='profiles' AND column_name='faculty_id'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN faculty_id UUID REFERENCES public.faculties(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='profiles' AND column_name='department_id'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ─── 5. Extend classes ────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='classes' AND column_name='faculty_id'
  ) THEN
    ALTER TABLE public.classes ADD COLUMN faculty_id UUID REFERENCES public.faculties(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='classes' AND column_name='department_id'
  ) THEN
    ALTER TABLE public.classes ADD COLUMN department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='classes' AND column_name='batch'
  ) THEN
    ALTER TABLE public.classes ADD COLUMN batch TEXT;
  END IF;
END $$;

-- ─── 6. Faculty Finance Managers ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.faculty_finance_managers (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id  UUID        NOT NULL REFERENCES public.faculties(id) ON DELETE CASCADE,
  profile_id  UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  assigned_by UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (faculty_id)   -- one finance manager per faculty
);

-- ─── 7. Class Finance Managers ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.class_finance_managers (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id    UUID        NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  profile_id  UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  assigned_by UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (class_id)   -- one finance manager per class
);

-- ─── 8. Faculty Utilities ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.faculty_utilities (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id      UUID        NOT NULL REFERENCES public.faculties(id) ON DELETE CASCADE,
  name            TEXT        NOT NULL,
  category        TEXT        NOT NULL DEFAULT 'facility',
  location        TEXT,
  status          TEXT        NOT NULL DEFAULT 'operational'
                              CHECK (status IN ('operational', 'maintenance', 'closed')),
  operating_hours TEXT,
  description     TEXT,
  contact_phone   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── 9. Faculty Needs & Requisitions ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.faculty_needs (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id      UUID        NOT NULL REFERENCES public.faculties(id) ON DELETE CASCADE,
  title           TEXT        NOT NULL,
  category        TEXT        NOT NULL DEFAULT 'equipment',
  priority        TEXT        NOT NULL DEFAULT 'medium'
                              CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  estimated_cost  NUMERIC     DEFAULT 0,
  status          TEXT        NOT NULL DEFAULT 'open'
                              CHECK (status IN ('open', 'in_progress', 'fulfilled', 'cancelled')),
  description     TEXT,
  requested_by    TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── 10. Indexes ──────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_departments_faculty_id   ON public.departments(faculty_id);
CREATE INDEX IF NOT EXISTS idx_profiles_faculty_id      ON public.profiles(faculty_id);
CREATE INDEX IF NOT EXISTS idx_profiles_department_id   ON public.profiles(department_id);
CREATE INDEX IF NOT EXISTS idx_classes_faculty_id       ON public.classes(faculty_id);
CREATE INDEX IF NOT EXISTS idx_classes_department_id    ON public.classes(department_id);
CREATE INDEX IF NOT EXISTS idx_ffm_faculty_id           ON public.faculty_finance_managers(faculty_id);
CREATE INDEX IF NOT EXISTS idx_ffm_profile_id           ON public.faculty_finance_managers(profile_id);
CREATE INDEX IF NOT EXISTS idx_cfm_class_id             ON public.class_finance_managers(class_id);
CREATE INDEX IF NOT EXISTS idx_cfm_profile_id           ON public.class_finance_managers(profile_id);
CREATE INDEX IF NOT EXISTS idx_faculty_utils_faculty_id ON public.faculty_utilities(faculty_id);
CREATE INDEX IF NOT EXISTS idx_faculty_needs_faculty_id ON public.faculty_needs(faculty_id);

-- ─── 11. RLS: faculties ────────────────────────────────────────────────────────
ALTER TABLE public.faculties ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super_admin_all_faculties"     ON public.faculties;
DROP POLICY IF EXISTS "auth_read_faculties"           ON public.faculties;
DROP POLICY IF EXISTS "ffm_update_assigned_faculty"   ON public.faculties;

CREATE POLICY "super_admin_all_faculties" ON public.faculties
  FOR ALL
  USING (user_role()::text = 'super_admin');

CREATE POLICY "auth_read_faculties" ON public.faculties
  FOR SELECT TO authenticated
  USING (true);

-- Faculty managers can edit/update their assigned faculty info, but CANNOT delete it
CREATE POLICY "ffm_update_assigned_faculty" ON public.faculties
  FOR UPDATE TO authenticated
  USING (
    id IN (
      SELECT faculty_id FROM public.faculty_finance_managers
      WHERE profile_id = auth.uid()
    )
  )
  WITH CHECK (
    id IN (
      SELECT faculty_id FROM public.faculty_finance_managers
      WHERE profile_id = auth.uid()
    )
  );

-- ─── 12. RLS: faculty_utilities ───────────────────────────────────────────────
ALTER TABLE public.faculty_utilities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super_admin_all_faculty_utilities" ON public.faculty_utilities;
DROP POLICY IF EXISTS "auth_read_faculty_utilities"       ON public.faculty_utilities;
DROP POLICY IF EXISTS "ffm_insert_faculty_utilities"      ON public.faculty_utilities;
DROP POLICY IF EXISTS "ffm_update_faculty_utilities"      ON public.faculty_utilities;

CREATE POLICY "super_admin_all_faculty_utilities" ON public.faculty_utilities
  FOR ALL USING (user_role()::text = 'super_admin');

CREATE POLICY "auth_read_faculty_utilities" ON public.faculty_utilities
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "ffm_insert_faculty_utilities" ON public.faculty_utilities
  FOR INSERT TO authenticated
  WITH CHECK (
    faculty_id IN (
      SELECT faculty_id FROM public.faculty_finance_managers
      WHERE profile_id = auth.uid()
    )
  );

CREATE POLICY "ffm_update_faculty_utilities" ON public.faculty_utilities
  FOR UPDATE TO authenticated
  USING (
    faculty_id IN (
      SELECT faculty_id FROM public.faculty_finance_managers
      WHERE profile_id = auth.uid()
    )
  )
  WITH CHECK (
    faculty_id IN (
      SELECT faculty_id FROM public.faculty_finance_managers
      WHERE profile_id = auth.uid()
    )
  );

-- ─── 13. RLS: faculty_needs ───────────────────────────────────────────────────
ALTER TABLE public.faculty_needs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super_admin_all_faculty_needs" ON public.faculty_needs;
DROP POLICY IF EXISTS "auth_read_faculty_needs"       ON public.faculty_needs;
DROP POLICY IF EXISTS "ffm_insert_faculty_needs"      ON public.faculty_needs;
DROP POLICY IF EXISTS "ffm_update_faculty_needs"      ON public.faculty_needs;

CREATE POLICY "super_admin_all_faculty_needs" ON public.faculty_needs
  FOR ALL USING (user_role()::text = 'super_admin');

CREATE POLICY "auth_read_faculty_needs" ON public.faculty_needs
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "ffm_insert_faculty_needs" ON public.faculty_needs
  FOR INSERT TO authenticated
  WITH CHECK (
    faculty_id IN (
      SELECT faculty_id FROM public.faculty_finance_managers
      WHERE profile_id = auth.uid()
    )
  );

CREATE POLICY "ffm_update_faculty_needs" ON public.faculty_needs
  FOR UPDATE TO authenticated
  USING (
    faculty_id IN (
      SELECT faculty_id FROM public.faculty_finance_managers
      WHERE profile_id = auth.uid()
    )
  )
  WITH CHECK (
    faculty_id IN (
      SELECT faculty_id FROM public.faculty_finance_managers
      WHERE profile_id = auth.uid()
    )
  );

-- ─── 10. RLS: departments ─────────────────────────────────────────────────────
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super_admin_all_departments" ON public.departments;
DROP POLICY IF EXISTS "auth_read_departments"       ON public.departments;

CREATE POLICY "super_admin_all_departments" ON public.departments
  FOR ALL
  USING (user_role()::text = 'super_admin');

CREATE POLICY "auth_read_departments" ON public.departments
  FOR SELECT TO authenticated
  USING (true);

-- ─── 11. RLS: faculty_finance_managers ───────────────────────────────────────
ALTER TABLE public.faculty_finance_managers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super_admin_ffm" ON public.faculty_finance_managers;
DROP POLICY IF EXISTS "ffm_read_own"   ON public.faculty_finance_managers;

CREATE POLICY "super_admin_ffm" ON public.faculty_finance_managers
  FOR ALL
  USING (user_role()::text = 'super_admin');

CREATE POLICY "ffm_read_own" ON public.faculty_finance_managers
  FOR SELECT TO authenticated
  USING (profile_id = auth.uid());

-- ─── 12. RLS: class_finance_managers ─────────────────────────────────────────
ALTER TABLE public.class_finance_managers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super_admin_cfm" ON public.class_finance_managers;
DROP POLICY IF EXISTS "cfm_read_own"   ON public.class_finance_managers;

CREATE POLICY "super_admin_cfm" ON public.class_finance_managers
  FOR ALL
  USING (user_role()::text = 'super_admin');

CREATE POLICY "cfm_read_own" ON public.class_finance_managers
  FOR SELECT TO authenticated
  USING (profile_id = auth.uid());

-- ─── 13. Update contributions RLS: class_finance_manager can INSERT ───────────
-- CFM can record contributions for their assigned class only
DROP POLICY IF EXISTS "cfm_insert_contributions" ON public.contributions;
CREATE POLICY "cfm_insert_contributions" ON public.contributions
  FOR INSERT TO authenticated
  WITH CHECK (
    user_role()::text = 'class_finance_manager'
    AND EXISTS (
      SELECT 1 FROM public.class_finance_managers cfm
      WHERE cfm.profile_id = auth.uid() AND cfm.class_id = contributions.class_id
    )
  );

-- CFM can read contributions for their assigned class only
DROP POLICY IF EXISTS "cfm_read_contributions" ON public.contributions;
CREATE POLICY "cfm_read_contributions" ON public.contributions
  FOR SELECT TO authenticated
  USING (
    user_role()::text = 'class_finance_manager'
    AND EXISTS (
      SELECT 1 FROM public.class_finance_managers cfm
      WHERE cfm.profile_id = auth.uid() AND cfm.class_id = contributions.class_id
    )
  );

-- ─── 14. Update expenses RLS: class_finance_manager can INSERT ───────────────
DROP POLICY IF EXISTS "cfm_insert_expenses" ON public.expenses;
CREATE POLICY "cfm_insert_expenses" ON public.expenses
  FOR INSERT TO authenticated
  WITH CHECK (
    user_role()::text = 'class_finance_manager'
    AND EXISTS (
      SELECT 1 FROM public.class_finance_managers cfm
      WHERE cfm.profile_id = auth.uid() AND cfm.class_id = expenses.class_id
    )
  );

DROP POLICY IF EXISTS "cfm_read_expenses" ON public.expenses;
CREATE POLICY "cfm_read_expenses" ON public.expenses
  FOR SELECT TO authenticated
  USING (
    user_role()::text = 'class_finance_manager'
    AND EXISTS (
      SELECT 1 FROM public.class_finance_managers cfm
      WHERE cfm.profile_id = auth.uid() AND cfm.class_id = expenses.class_id
    )
  );

-- ─── 15. Faculty Finance Manager: read contributions/expenses for faculty ──────
DROP POLICY IF EXISTS "ffm_read_contributions" ON public.contributions;
CREATE POLICY "ffm_read_contributions" ON public.contributions
  FOR SELECT TO authenticated
  USING (
    user_role()::text = 'faculty_finance_manager'
    AND EXISTS (
      SELECT 1 FROM public.faculty_finance_managers ffm
      JOIN public.classes c ON c.faculty_id = ffm.faculty_id
      WHERE ffm.profile_id = auth.uid() AND c.id = contributions.class_id
    )
  );

DROP POLICY IF EXISTS "ffm_read_expenses" ON public.expenses;
CREATE POLICY "ffm_read_expenses" ON public.expenses
  FOR SELECT TO authenticated
  USING (
    user_role()::text = 'faculty_finance_manager'
    AND EXISTS (
      SELECT 1 FROM public.faculty_finance_managers ffm
      JOIN public.classes c ON c.faculty_id = ffm.faculty_id
      WHERE ffm.profile_id = auth.uid() AND c.id = expenses.class_id
    )
  );

DROP POLICY IF EXISTS "ffm_read_classes" ON public.classes;
CREATE POLICY "ffm_read_classes" ON public.classes
  FOR SELECT TO authenticated
  USING (
    user_role()::text = 'faculty_finance_manager'
    AND EXISTS (
      SELECT 1 FROM public.faculty_finance_managers ffm
      WHERE ffm.profile_id = auth.uid() AND ffm.faculty_id = classes.faculty_id
    )
  );

DROP POLICY IF EXISTS "ffm_read_profiles" ON public.profiles;
CREATE POLICY "ffm_read_profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    user_role()::text = 'faculty_finance_manager'
    AND (
      -- Can see students in their faculty
      EXISTS (
        SELECT 1 FROM public.faculty_finance_managers ffm
        WHERE ffm.profile_id = auth.uid() AND ffm.faculty_id = profiles.faculty_id
      )
      -- Can always see themselves
      OR id = auth.uid()
    )
  );

-- ─── 16. Helper RPCs ─────────────────────────────────────────────────────────

-- Get the faculty assigned to the current faculty_finance_manager
CREATE OR REPLACE FUNCTION public.get_my_faculty()
RETURNS TABLE (faculty_id UUID, faculty_name TEXT, faculty_status TEXT)
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  RETURN QUERY
  SELECT f.id, f.name::TEXT, f.status::TEXT
  FROM public.faculty_finance_managers ffm
  JOIN public.faculties f ON f.id = ffm.faculty_id
  WHERE ffm.profile_id = auth.uid();
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_my_faculty() TO authenticated;

-- Get the class assigned to the current class_finance_manager
CREATE OR REPLACE FUNCTION public.get_my_managed_class()
RETURNS TABLE (class_id UUID, class_name TEXT, faculty_id UUID, batch TEXT)
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  RETURN QUERY
  SELECT c.id, c.name::TEXT, c.faculty_id, c.batch::TEXT
  FROM public.class_finance_managers cfm
  JOIN public.classes c ON c.id = cfm.class_id
  WHERE cfm.profile_id = auth.uid();
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_my_managed_class() TO authenticated;

-- Faculty financial summary (used by FFM dashboard)
CREATE OR REPLACE FUNCTION public.get_faculty_financial_summary(p_faculty_id UUID)
RETURNS TABLE (
  total_students      BIGINT,
  total_classes       BIGINT,
  total_collected     NUMERIC,
  total_expenses      NUMERIC,
  balance             NUMERIC
)
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  RETURN QUERY
  SELECT
    (SELECT COUNT(*) FROM public.profiles p WHERE p.faculty_id = p_faculty_id AND p.role::TEXT = 'student')::BIGINT,
    (SELECT COUNT(*) FROM public.classes c WHERE c.faculty_id = p_faculty_id)::BIGINT,
    COALESCE((
      SELECT SUM(co.amount)
      FROM public.contributions co
      JOIN public.classes c ON c.id = co.class_id
      WHERE c.faculty_id = p_faculty_id AND co.deleted_at IS NULL
    ), 0),
    COALESCE((
      SELECT SUM(e.amount)
      FROM public.expenses e
      JOIN public.classes c ON c.id = e.class_id
      WHERE c.faculty_id = p_faculty_id
    ), 0),
    COALESCE((
      SELECT SUM(co.amount)
      FROM public.contributions co
      JOIN public.classes c ON c.id = co.class_id
      WHERE c.faculty_id = p_faculty_id AND co.deleted_at IS NULL
    ), 0) -
    COALESCE((
      SELECT SUM(e.amount)
      FROM public.expenses e
      JOIN public.classes c ON c.id = e.class_id
      WHERE c.faculty_id = p_faculty_id
    ), 0);
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_faculty_financial_summary(UUID) TO authenticated;

-- ─── 14. Assign Class to Department with Student Cascade ─────────────────────
CREATE OR REPLACE FUNCTION public.assign_class_to_department(
  p_class_id UUID,
  p_department_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_faculty_id UUID;
  v_updated_count INT;
BEGIN
  -- If assigning to a department, lookup its parent faculty
  IF p_department_id IS NOT NULL THEN
    SELECT faculty_id INTO v_faculty_id FROM public.departments WHERE id = p_department_id;
    IF v_faculty_id IS NULL THEN
      RAISE EXCEPTION 'Department % not found', p_department_id;
    END IF;
  ELSE
    v_faculty_id := NULL;
  END IF;

  -- 1. Update the class
  UPDATE public.classes
  SET department_id = p_department_id,
      faculty_id = COALESCE(v_faculty_id, faculty_id)
  WHERE id = p_class_id;

  -- 2. Cascade update to all students currently enrolled in this class
  UPDATE public.profiles
  SET department_id = p_department_id,
      faculty_id = COALESCE(v_faculty_id, faculty_id)
  WHERE class_id = p_class_id AND role::TEXT = 'student';

  GET DIAGNOSTICS v_updated_count = ROW_COUNT;

  RETURN jsonb_build_object(
    'success', true,
    'class_id', p_class_id,
    'department_id', p_department_id,
    'faculty_id', v_faculty_id,
    'students_updated', v_updated_count
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.assign_class_to_department(UUID, UUID) TO authenticated;

-- ─── 19. Extend recycle_bin constraint for faculty & department ────────────────
DO $$
BEGIN
  ALTER TABLE public.recycle_bin DROP CONSTRAINT IF EXISTS recycle_bin_item_type_check;
  ALTER TABLE public.recycle_bin ADD CONSTRAINT recycle_bin_item_type_check 
    CHECK (item_type IN ('contribution', 'expense', 'student', 'class', 'faculty', 'department'));
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

