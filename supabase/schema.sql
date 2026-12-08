-- ============================================================
-- PLATAFORMA "kpi" — SCHEMA V10.0 DEFINITIVO
-- Supabase PostgreSQL | Zona horaria: America/Guayaquil (UTC-5)
-- ============================================================

-- ------------------------------------------------------------
-- 1. EXTENSIONES
-- ------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS unaccent SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm  SCHEMA public;

-- ------------------------------------------------------------
-- 2. FUNCIÓN IMMUTABLE PARA ÍNDICES GIN (debe ir antes de los índices)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.immutable_unaccent(text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
STRICT
AS $$
  SELECT public.unaccent('public.unaccent', $1)
$$;

-- ------------------------------------------------------------
-- 3. TABLAS (en orden de dependencia)
-- ------------------------------------------------------------

-- 3.1 app_settings
CREATE TABLE IF NOT EXISTS public.app_settings (
  key        text        PRIMARY KEY,
  value      text        NOT NULL,
  updated_at timestamptz DEFAULT now()
);

-- 3.2 companies
CREATE TABLE IF NOT EXISTS public.companies (
  id                     uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name                   text        NOT NULL,
  ruc                    text        UNIQUE NOT NULL,
  encrypted_api_key      text        NOT NULL,
  api_key_iv             text        NOT NULL,
  api_key_tag            text        NOT NULL,
  visit_alert_days       int         NOT NULL DEFAULT 30,
  is_active              boolean     NOT NULL DEFAULT true,
  is_syncing             boolean     NOT NULL DEFAULT false,
  sync_locked_at         timestamptz,
  last_synced_at         timestamptz,
  sync_cursor_date       date,
  historical_cursor_date date,
  historical_completed   boolean     NOT NULL DEFAULT false,
  created_at             timestamptz NOT NULL DEFAULT now()
);

-- 3.3 profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id                  uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id          uuid        REFERENCES public.companies(id) ON DELETE CASCADE,
  role                text        NOT NULL CHECK (role IN ('superadmin', 'admin', 'vendor')),
  contifico_vendor_id text,
  full_name           text        NOT NULL,
  email               text        NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now()
);

-- 3.4 contifico_vendors
CREATE TABLE IF NOT EXISTS public.contifico_vendors (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contifico_id   text NOT NULL,
  name           text NOT NULL,
  identification text,
  UNIQUE(company_id, contifico_id)
);

-- 3.5 clients
CREATE TABLE IF NOT EXISTS public.clients (
  id                 uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id         uuid          NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contifico_id       text          NOT NULL,
  ruc                text,
  business_name      text          NOT NULL,
  city               text,
  address            text,
  phone              text,
  email              text,
  assigned_vendor_id text,
  credit_limit       numeric(14,2) DEFAULT 0,
  UNIQUE(company_id, contifico_id)
);

-- 3.6 products
CREATE TABLE IF NOT EXISTS public.products (
  id             uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     uuid          NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contifico_id   text          NOT NULL,
  sku            text,
  name           text          NOT NULL,
  brand_clean    text          NOT NULL DEFAULT 'SIN MARCA',
  category_clean text          NOT NULL DEFAULT 'SIN CATEGORÍA',
  unit_price     numeric(14,4) DEFAULT 0,
  UNIQUE(company_id, contifico_id)
);

-- 3.7 invoices
CREATE TABLE IF NOT EXISTS public.invoices (
  id                 uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id         uuid          NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contifico_id       text          NOT NULL,
  doc_type           text          NOT NULL CHECK (doc_type IN ('FAC', 'NCT')),
  doc_number         text,
  issue_date         date          NOT NULL,
  due_date           date,
  client_id          uuid          NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  doc_vendor_id      text,
  assigned_vendor_id text,
  total_with_vat     numeric(14,2) NOT NULL DEFAULT 0,
  is_credit          boolean       NOT NULL DEFAULT false,
  balance_due        numeric(14,2) NOT NULL DEFAULT 0,
  UNIQUE(company_id, contifico_id)
);

-- 3.8 invoice_items
CREATE TABLE IF NOT EXISTS public.invoice_items (
  id                  uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id          uuid          NOT NULL REFERENCES public.companies(id)  ON DELETE CASCADE,
  invoice_id          uuid          NOT NULL REFERENCES public.invoices(id)   ON DELETE CASCADE,
  product_id          uuid          NOT NULL REFERENCES public.products(id)   ON DELETE CASCADE,
  quantity            numeric(14,4) NOT NULL DEFAULT 0,
  line_total_with_vat numeric(14,2) NOT NULL DEFAULT 0
);

-- 3.9 collections
CREATE TABLE IF NOT EXISTS public.collections (
  id              uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      uuid          NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contifico_id    text          NOT NULL,
  invoice_id      uuid          NOT NULL REFERENCES public.invoices(id)  ON DELETE CASCADE,
  collection_date date          NOT NULL,
  amount          numeric(14,2) NOT NULL DEFAULT 0,
  UNIQUE(company_id, contifico_id)
);

-- 3.10 client_visits
CREATE TABLE IF NOT EXISTS public.client_visits (
  id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id        uuid         NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  client_id         uuid         NOT NULL REFERENCES public.clients(id)   ON DELETE CASCADE,
  user_id           uuid         NOT NULL REFERENCES public.profiles(id)  ON DELETE CASCADE,
  client_request_id uuid         NOT NULL,
  visit_date        date         NOT NULL DEFAULT ((NOW() AT TIME ZONE 'America/Guayaquil')::date),
  visit_timestamp   timestamptz  NOT NULL DEFAULT now(),
  outcome           text         NOT NULL CHECK (outcome IN ('atendido', 'no_concretado', 'no_contesta')),
  address_text      text,
  latitude          numeric(10,7),
  longitude         numeric(10,7),
  notes             text,
  UNIQUE(company_id, client_request_id)
);

-- 3.11 company_filter_options
CREATE TABLE IF NOT EXISTS public.company_filter_options (
  company_id  uuid        PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  cities      text[]      NOT NULL DEFAULT '{}',
  brands      text[]      NOT NULL DEFAULT '{}',
  categories  text[]      NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- 3.12 sync_logs
CREATE TABLE IF NOT EXISTS public.sync_logs (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id        uuid        NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  status            text        NOT NULL CHECK (status IN ('success', 'error')),
  records_processed int         NOT NULL DEFAULT 0,
  error_message     text,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- 3.13 client_kpis
CREATE TABLE IF NOT EXISTS public.client_kpis (
  client_id                    uuid          PRIMARY KEY REFERENCES public.clients(id) ON DELETE CASCADE,
  company_id                   uuid          NOT NULL REFERENCES public.companies(id)  ON DELETE CASCADE,
  -- Métricas comerciales
  net_sales_all                numeric(14,2) DEFAULT 0,
  net_sales_90d                numeric(14,2) DEFAULT 0,
  order_count_all              int           DEFAULT 0,
  order_count_90d              int           DEFAULT 0,
  avg_ticket_all               numeric(14,2) DEFAULT 0,
  avg_ticket_90d               numeric(14,2) DEFAULT 0,
  max_ticket_all               numeric(14,2) DEFAULT 0,
  avg_days_between_orders      numeric(10,2),
  days_since_last_order        int,
  last_order_date              date,
  -- Crédito y pago
  cash_orders_count            int           DEFAULT 0,
  credit_orders_count          int           DEFAULT 0,
  avg_credit_payment_days      numeric(10,2) DEFAULT 0,
  payment_reference_days       int           DEFAULT 0,
  payment_rating               text          NOT NULL DEFAULT 'bueno'      CHECK (payment_rating      IN ('bueno', 'regular', 'riesgoso')),
  open_60d_plus_count          int           DEFAULT 0,
  open_60d_plus_amount         numeric(14,2) DEFAULT 0,
  current_balance_due          numeric(14,2) DEFAULT 0,
  -- Visitas
  visits_total_all             int           DEFAULT 0,
  visits_attended_all          int           DEFAULT 0,
  visits_not_closed_all        int           DEFAULT 0,
  visits_no_answer_all         int           DEFAULT 0,
  contact_rate_pct             numeric(5,2)  DEFAULT 0,
  visit_to_sale_conversion_pct numeric(5,2)  DEFAULT 0,
  last_visit_date              date,
  days_since_last_visit        int,
  visit_alert_status           text          NOT NULL DEFAULT 'por_visitar' CHECK (visit_alert_status IN ('al_dia', 'por_visitar', 'critico')),
  -- Rankings JSONB
  top_products_all             jsonb         DEFAULT '[]'::jsonb,
  top_products_90d             jsonb         DEFAULT '[]'::jsonb,
  top_brands_all               jsonb         DEFAULT '[]'::jsonb,
  top_brands_90d               jsonb         DEFAULT '[]'::jsonb,
  top_categories_all           jsonb         DEFAULT '[]'::jsonb,
  top_categories_90d           jsonb         DEFAULT '[]'::jsonb,
  price_tier                   text          NOT NULL DEFAULT 'mid'         CHECK (price_tier          IN ('low', 'mid', 'high')),
  updated_at                   timestamptz   NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- 4. ÍNDICES
-- ------------------------------------------------------------

-- GIN trigram para búsqueda en cascada (immutable_unaccent obligatorio)
CREATE INDEX IF NOT EXISTS idx_clients_business_name_gin
  ON public.clients USING GIN (public.immutable_unaccent(business_name) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_clients_ruc_gin
  ON public.clients USING GIN (ruc gin_trgm_ops);

-- B-Tree para filtros y joins frecuentes
CREATE INDEX IF NOT EXISTS idx_clients_company         ON public.clients      (company_id);
CREATE INDEX IF NOT EXISTS idx_invoices_company_client ON public.invoices     (company_id, client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_issue_date     ON public.invoices     (company_id, issue_date);
CREATE INDEX IF NOT EXISTS idx_invoices_doc_vendor     ON public.invoices     (company_id, doc_vendor_id);
CREATE INDEX IF NOT EXISTS idx_invoices_asgn_vendor    ON public.invoices     (company_id, assigned_vendor_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice   ON public.invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_product   ON public.invoice_items(product_id);
CREATE INDEX IF NOT EXISTS idx_collections_invoice     ON public.collections  (invoice_id);
CREATE INDEX IF NOT EXISTS idx_client_visits_client    ON public.client_visits(company_id, client_id);
CREATE INDEX IF NOT EXISTS idx_client_visits_date      ON public.client_visits(company_id, visit_date);
CREATE INDEX IF NOT EXISTS idx_client_kpis_company     ON public.client_kpis  (company_id);
CREATE INDEX IF NOT EXISTS idx_client_kpis_visit_st    ON public.client_kpis  (company_id, visit_alert_status);
CREATE INDEX IF NOT EXISTS idx_client_kpis_payment     ON public.client_kpis  (company_id, payment_rating);
CREATE INDEX IF NOT EXISTS idx_sync_logs_company       ON public.sync_logs    (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_company        ON public.profiles     (company_id);

-- ------------------------------------------------------------
-- 5. FUNCIONES HELPER (SECURITY DEFINER — evitan recursión en RLS)
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_my_company_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT company_id FROM public.profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'superadmin'
  )
$$;

CREATE OR REPLACE FUNCTION public.get_my_contifico_vendor_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT contifico_vendor_id FROM public.profiles WHERE id = auth.uid()
$$;

-- ------------------------------------------------------------
-- 6. ROW LEVEL SECURITY — habilitar en las 13 tablas
-- ------------------------------------------------------------

ALTER TABLE public.app_settings           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contifico_vendors      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_visits          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_filter_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_logs              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_kpis            ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- 7. POLÍTICAS RLS
-- ------------------------------------------------------------

-- app_settings: solo superadmin
CREATE POLICY "superadmin_read_app_settings" ON public.app_settings
  FOR SELECT TO authenticated
  USING (public.is_superadmin());

-- companies: superadmin ve todo; admin/vendor ven su empresa
CREATE POLICY "superadmin_all_companies" ON public.companies
  FOR ALL TO authenticated
  USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

CREATE POLICY "user_read_own_company" ON public.companies
  FOR SELECT TO authenticated
  USING (id = public.get_my_company_id() AND NOT public.is_superadmin());

-- profiles: superadmin ve todo; usuarios ven su empresa y su propio perfil
CREATE POLICY "superadmin_all_profiles" ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

CREATE POLICY "user_read_company_profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    NOT public.is_superadmin()
    AND (
      id = auth.uid()
      OR company_id = public.get_my_company_id()
    )
  );

-- contifico_vendors
CREATE POLICY "user_read_company_vendors" ON public.contifico_vendors
  FOR SELECT TO authenticated
  USING (company_id = public.get_my_company_id());

-- clients: todos ven todos los clientes de su empresa
CREATE POLICY "user_read_company_clients" ON public.clients
  FOR SELECT TO authenticated
  USING (company_id = public.get_my_company_id());

-- products
CREATE POLICY "user_read_company_products" ON public.products
  FOR SELECT TO authenticated
  USING (company_id = public.get_my_company_id());

-- invoices: admin/superadmin ven todos; vendor solo los propios
CREATE POLICY "admin_read_all_invoices" ON public.invoices
  FOR SELECT TO authenticated
  USING (
    company_id = public.get_my_company_id()
    AND public.get_my_role() IN ('superadmin', 'admin')
  );

CREATE POLICY "vendor_read_own_invoices" ON public.invoices
  FOR SELECT TO authenticated
  USING (
    company_id = public.get_my_company_id()
    AND public.get_my_role() = 'vendor'
    AND (
      doc_vendor_id      = public.get_my_contifico_vendor_id()
      OR assigned_vendor_id = public.get_my_contifico_vendor_id()
    )
  );

-- invoice_items: misma lógica que invoices
CREATE POLICY "admin_read_all_invoice_items" ON public.invoice_items
  FOR SELECT TO authenticated
  USING (
    company_id = public.get_my_company_id()
    AND public.get_my_role() IN ('superadmin', 'admin')
  );

CREATE POLICY "vendor_read_own_invoice_items" ON public.invoice_items
  FOR SELECT TO authenticated
  USING (
    company_id = public.get_my_company_id()
    AND public.get_my_role() = 'vendor'
    AND EXISTS (
      SELECT 1 FROM public.invoices i
      WHERE i.id = invoice_id
        AND (
          i.doc_vendor_id      = public.get_my_contifico_vendor_id()
          OR i.assigned_vendor_id = public.get_my_contifico_vendor_id()
        )
    )
  );

-- collections: misma lógica que invoices
CREATE POLICY "admin_read_all_collections" ON public.collections
  FOR SELECT TO authenticated
  USING (
    company_id = public.get_my_company_id()
    AND public.get_my_role() IN ('superadmin', 'admin')
  );

CREATE POLICY "vendor_read_own_collections" ON public.collections
  FOR SELECT TO authenticated
  USING (
    company_id = public.get_my_company_id()
    AND public.get_my_role() = 'vendor'
    AND EXISTS (
      SELECT 1 FROM public.invoices i
      WHERE i.id = invoice_id
        AND (
          i.doc_vendor_id      = public.get_my_contifico_vendor_id()
          OR i.assigned_vendor_id = public.get_my_contifico_vendor_id()
        )
    )
  );

-- client_visits: todos ven y registran visitas de su empresa
CREATE POLICY "user_read_company_visits" ON public.client_visits
  FOR SELECT TO authenticated
  USING (company_id = public.get_my_company_id());

CREATE POLICY "user_insert_company_visit" ON public.client_visits
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.get_my_company_id()
    AND user_id = auth.uid()
  );

-- company_filter_options
CREATE POLICY "user_read_filter_options" ON public.company_filter_options
  FOR SELECT TO authenticated
  USING (company_id = public.get_my_company_id());

-- sync_logs: superadmin ve todos; admin ve los de su empresa
CREATE POLICY "superadmin_read_all_sync_logs" ON public.sync_logs
  FOR SELECT TO authenticated
  USING (public.is_superadmin());

CREATE POLICY "admin_read_own_sync_logs" ON public.sync_logs
  FOR SELECT TO authenticated
  USING (
    company_id = public.get_my_company_id()
    AND public.get_my_role() = 'admin'
  );

-- client_kpis: todos ven los de su empresa
CREATE POLICY "user_read_company_kpis" ON public.client_kpis
  FOR SELECT TO authenticated
  USING (company_id = public.get_my_company_id());

-- ------------------------------------------------------------
-- 8. TRIGGER: on_auth_user_created
--    Asigna superadmin si el email coincide con app_settings
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_superadmin_email text;
  v_role             text;
BEGIN
  SELECT value INTO v_superadmin_email
  FROM public.app_settings
  WHERE key = 'superadmin_email';

  v_role := CASE
    WHEN NEW.email = v_superadmin_email THEN 'superadmin'
    ELSE 'admin'  -- los vendors los crea el admin via API con service role
  END;

  INSERT INTO public.profiles (id, company_id, role, full_name, email)
  VALUES (
    NEW.id,
    NULL,  -- se asocia a empresa al completar el registro de empresa
    v_role,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------
-- 9. FUNCIONES RPC (SECURITY DEFINER — bypassean RLS)
-- ------------------------------------------------------------

-- ── RPC 1: Búsqueda en cascada (hasta 15 resultados) ──────────
CREATE OR REPLACE FUNCTION public.search_clients_cascade(
  p_company_id uuid,
  p_query      text
)
RETURNS TABLE (
  id                 uuid,
  business_name      text,
  ruc                text,
  city               text,
  visit_alert_status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.business_name,
    c.ruc,
    c.city,
    COALESCE(ck.visit_alert_status, 'por_visitar') AS visit_alert_status
  FROM public.clients c
  LEFT JOIN public.client_kpis ck ON ck.client_id = c.id
  WHERE c.company_id = p_company_id
    -- Validación tenant: solo el propio company_id o superadmin
    AND (public.is_superadmin() OR p_company_id = public.get_my_company_id())
    AND (
      public.immutable_unaccent(c.business_name) ILIKE '%' || public.immutable_unaccent(p_query) || '%'
      OR c.ruc ILIKE '%' || p_query || '%'
    )
  ORDER BY
    CASE WHEN public.immutable_unaccent(c.business_name) ILIKE public.immutable_unaccent(p_query) || '%' THEN 0 ELSE 1 END,
    COALESCE(ck.net_sales_all, 0) DESC,
    c.business_name
  LIMIT 15;
$$;

-- ── RPC 2: Dashboard ventas por vendedor con filtros y paginación ──
CREATE OR REPLACE FUNCTION public.get_vendor_sales_filtered(
  p_company_id          uuid,
  p_vendor_mode         text    DEFAULT 'doc_vendor_id',
  p_vendor_contifico_id text    DEFAULT NULL,
  p_start_date          date    DEFAULT NULL,
  p_end_date            date    DEFAULT NULL,
  p_city                text    DEFAULT NULL,
  p_brand               text    DEFAULT NULL,
  p_category            text    DEFAULT NULL,
  p_payment_rating      text    DEFAULT NULL,
  p_visit_alert_status  text    DEFAULT NULL,
  p_page                int     DEFAULT 1,
  p_page_size           int     DEFAULT 25
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start  date;
  v_end    date;
  v_offset int;
  v_result jsonb;
BEGIN
  -- Validación tenant
  IF NOT (public.is_superadmin() OR p_company_id = public.get_my_company_id()) THEN
    RAISE EXCEPTION 'acceso denegado: company_id no pertenece al usuario autenticado';
  END IF;

  v_start  := COALESCE(p_start_date, (NOW() AT TIME ZONE 'America/Guayaquil')::date - INTERVAL '90 days');
  v_end    := COALESCE(p_end_date,   (NOW() AT TIME ZONE 'America/Guayaquil')::date);
  v_offset := (p_page - 1) * p_page_size;

  WITH base_invoices AS (
    -- Facturas dentro del rango y filtro de vendedor
    SELECT
      i.id,
      i.client_id,
      i.doc_type,
      i.total_with_vat,
      i.doc_vendor_id,
      i.assigned_vendor_id,
      i.issue_date
    FROM public.invoices i
    WHERE i.company_id = p_company_id
      AND i.issue_date BETWEEN v_start AND v_end
      AND (
        p_vendor_contifico_id IS NULL
        OR (p_vendor_mode = 'doc_vendor_id'      AND i.doc_vendor_id      = p_vendor_contifico_id)
        OR (p_vendor_mode = 'assigned_vendor_id' AND i.assigned_vendor_id = p_vendor_contifico_id)
        OR (p_vendor_mode = 'both'               AND (
              i.doc_vendor_id      = p_vendor_contifico_id
              OR i.assigned_vendor_id = p_vendor_contifico_id
           ))
      )
  ),
  brand_cat_ids AS (
    -- IDs de facturas con la marca/categoría solicitada (solo si se filtra)
    SELECT DISTINCT ii.invoice_id
    FROM public.invoice_items ii
    JOIN public.products pr ON pr.id = ii.product_id AND pr.company_id = p_company_id
    WHERE ii.invoice_id IN (SELECT id FROM base_invoices)
      AND (p_brand    IS NULL OR pr.brand_clean    = p_brand)
      AND (p_category IS NULL OR pr.category_clean = p_category)
  ),
  filtered_invoices AS (
    SELECT bi.*
    FROM base_invoices bi
    WHERE (p_brand IS NULL AND p_category IS NULL)
       OR bi.id IN (SELECT invoice_id FROM brand_cat_ids)
  ),
  last_fac AS (
    -- Vendedor facturador de la FAC más reciente por cliente
    SELECT DISTINCT ON (client_id)
      client_id,
      doc_vendor_id
    FROM filtered_invoices
    WHERE doc_type = 'FAC'
    ORDER BY client_id, issue_date DESC
  ),
  client_sales AS (
    SELECT
      fi.client_id,
      SUM(CASE WHEN fi.doc_type = 'FAC' THEN fi.total_with_vat ELSE 0 END)
        - SUM(CASE WHEN fi.doc_type = 'NCT' THEN fi.total_with_vat ELSE 0 END) AS net_sales,
      SUM(CASE WHEN fi.doc_type = 'FAC' THEN fi.total_with_vat ELSE 0 END)      AS gross_sales,
      SUM(CASE WHEN fi.doc_type = 'NCT' THEN fi.total_with_vat ELSE 0 END)      AS credit_notes,
      COUNT(CASE WHEN fi.doc_type = 'FAC' THEN 1 END)::int                      AS invoice_count,
      MAX(CASE WHEN fi.doc_type = 'FAC' THEN fi.issue_date END)                 AS last_order_date
    FROM filtered_invoices fi
    GROUP BY fi.client_id
  ),
  client_data AS (
    SELECT
      c.id,
      c.business_name,
      c.ruc,
      c.city,
      c.assigned_vendor_id                                                AS client_assigned_vendor_id,
      lf.doc_vendor_id                                                    AS last_doc_vendor_id,
      cs.net_sales,
      cs.gross_sales,
      cs.credit_notes,
      cs.invoice_count,
      cs.last_order_date,
      COALESCE(ck.payment_rating,      'bueno')      AS payment_rating,
      COALESCE(ck.payment_reference_days, 0)         AS payment_reference_days,
      COALESCE(ck.visit_alert_status, 'por_visitar') AS visit_alert_status,
      ck.days_since_last_visit
    FROM client_sales cs
    JOIN public.clients c     ON c.id  = cs.client_id
    LEFT JOIN last_fac lf     ON lf.client_id = cs.client_id
    LEFT JOIN public.client_kpis ck ON ck.client_id = cs.client_id
    WHERE (p_city             IS NULL OR c.city                                        = p_city)
      AND (p_payment_rating   IS NULL OR COALESCE(ck.payment_rating,  'bueno')         = p_payment_rating)
      AND (p_visit_alert_status IS NULL OR COALESCE(ck.visit_alert_status,'por_visitar') = p_visit_alert_status)
  ),
  ranked AS (
    SELECT
      *,
      ROW_NUMBER() OVER (ORDER BY net_sales DESC) AS rn,
      COUNT(*)     OVER ()                         AS total_rows
    FROM client_data
  )
  SELECT jsonb_build_object(
    'summary', (
      SELECT jsonb_build_object(
        'total_net_sales',    COALESCE(SUM(cd.net_sales),    0),
        'total_gross_sales',  COALESCE(SUM(cd.gross_sales),  0),
        'total_credit_notes', COALESCE(SUM(cd.credit_notes), 0),
        'total_invoices',     COALESCE(SUM(cd.invoice_count), 0)::int,
        'active_clients',     COUNT(*)::int,
        'avg_ticket',         CASE
                                WHEN SUM(cd.invoice_count) > 0
                                THEN ROUND(SUM(cd.net_sales) / SUM(cd.invoice_count), 2)
                                ELSE 0
                              END,
        'payment_health', jsonb_build_object(
          'bueno',    COUNT(*) FILTER (WHERE cd.payment_rating = 'bueno'),
          'regular',  COUNT(*) FILTER (WHERE cd.payment_rating = 'regular'),
          'riesgoso', COUNT(*) FILTER (WHERE cd.payment_rating = 'riesgoso')
        )
      ) FROM client_data cd
    ),
    'total_rows', COALESCE((SELECT r.total_rows FROM ranked r LIMIT 1), 0),
    'clients', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id',                     r.id,
          'business_name',          r.business_name,
          'ruc',                    r.ruc,
          'city',                   r.city,
          'doc_vendor_id',          r.last_doc_vendor_id,
          'assigned_vendor_id',     r.client_assigned_vendor_id,
          'net_sales',              r.net_sales,
          'gross_sales',            r.gross_sales,
          'credit_notes',           r.credit_notes,
          'invoice_count',          r.invoice_count,
          'avg_ticket',             CASE WHEN r.invoice_count > 0
                                      THEN ROUND(r.net_sales / r.invoice_count, 2)
                                      ELSE 0 END,
          'last_order_date',        r.last_order_date,
          'payment_rating',         r.payment_rating,
          'payment_reference_days', r.payment_reference_days,
          'visit_alert_status',     r.visit_alert_status,
          'days_since_last_visit',  r.days_since_last_visit
        )
      )
      FROM ranked r
      WHERE r.rn > v_offset AND r.rn <= v_offset + p_page_size
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- ── RPC 3: Métricas de visitas de un cliente en un rango ──────
CREATE OR REPLACE FUNCTION public.get_client_visit_metrics(
  p_company_id uuid,
  p_client_id  uuid,
  p_start_date date DEFAULT NULL,
  p_end_date   date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start  date;
  v_end    date;
  v_result jsonb;
BEGIN
  -- Validación tenant
  IF NOT (public.is_superadmin() OR p_company_id = public.get_my_company_id()) THEN
    RAISE EXCEPTION 'acceso denegado: company_id no pertenece al usuario autenticado';
  END IF;

  v_start := COALESCE(p_start_date, '2021-01-01'::date);
  v_end   := COALESCE(p_end_date,   (NOW() AT TIME ZONE 'America/Guayaquil')::date);

  WITH visit_data AS (
    SELECT
      cv.id,
      cv.visit_date,
      cv.visit_timestamp,
      cv.outcome,
      cv.address_text,
      cv.latitude,
      cv.longitude,
      cv.notes,
      p.full_name AS vendor_name,
      EXISTS (
        SELECT 1 FROM public.invoices i
        WHERE i.company_id = p_company_id
          AND i.client_id  = p_client_id
          AND i.doc_type   = 'FAC'
          AND i.issue_date BETWEEN cv.visit_date AND cv.visit_date + 7
      ) AS has_sale_within_7d
    FROM public.client_visits cv
    JOIN public.profiles p ON p.id = cv.user_id
    WHERE cv.company_id = p_company_id
      AND cv.client_id  = p_client_id
      AND cv.visit_date BETWEEN v_start AND v_end
  )
  SELECT jsonb_build_object(
    'kpis', (
      SELECT jsonb_build_object(
        'visits_total',     COUNT(*)::int,
        'attended',         COUNT(*) FILTER (WHERE outcome = 'atendido')::int,
        'not_closed',       COUNT(*) FILTER (WHERE outcome = 'no_concretado')::int,
        'no_answer',        COUNT(*) FILTER (WHERE outcome = 'no_contesta')::int,
        'contact_rate_pct', ROUND(
          (COUNT(*) FILTER (WHERE outcome = 'atendido')::numeric / NULLIF(COUNT(*), 0)) * 100, 2
        ),
        'conversion_pct',   ROUND(
          (COUNT(*) FILTER (WHERE has_sale_within_7d = true)::numeric / NULLIF(COUNT(*), 0)) * 100, 2
        )
      ) FROM visit_data
    ),
    'visits', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id',               vd.id,
          'visit_date',       vd.visit_date,
          'visit_timestamp',  vd.visit_timestamp,
          'outcome',          vd.outcome,
          'vendor_name',      vd.vendor_name,
          'address_text',     vd.address_text,
          'latitude',         vd.latitude,
          'longitude',        vd.longitude,
          'notes',            vd.notes,
          'has_sale_within_7d', vd.has_sale_within_7d
        ) ORDER BY vd.visit_timestamp DESC
      ) FROM visit_data vd
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- ── RPC 4: Recálculo diario de KPIs de antigüedad (sin API Contífico) ──
CREATE OR REPLACE FUNCTION public.refresh_daily_aging_kpis()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (NOW() AT TIME ZONE 'America/Guayaquil')::date;
BEGIN
  WITH invoice_stats AS (
    -- Precalcula estadísticas de facturas abiertas por cliente
    SELECT
      i.client_id,
      i.company_id,
      MIN(CASE WHEN i.balance_due > 0 AND i.doc_type = 'FAC'
               THEN i.issue_date END)                                  AS oldest_open_date,
      COUNT(CASE WHEN i.balance_due > 0
                      AND i.doc_type = 'FAC'
                      AND (v_today - i.issue_date) > 60
                 THEN 1 END)::int                                      AS open_60d_plus_count,
      COALESCE(SUM(CASE WHEN i.balance_due > 0
                             AND i.doc_type = 'FAC'
                             AND (v_today - i.issue_date) > 60
                        THEN i.balance_due ELSE 0 END), 0)             AS open_60d_plus_amount
    FROM public.invoices i
    GROUP BY i.client_id, i.company_id
  ),
  computed AS (
    -- Calcula todos los nuevos valores para cada cliente
    SELECT
      ck.client_id,
      -- días de inactividad comercial
      CASE WHEN ck.last_order_date IS NOT NULL
           THEN (v_today - ck.last_order_date) ELSE NULL END           AS new_days_since_last_order,
      -- payment_reference_days = GREATEST(avg_credit_days, días desde factura más antigua abierta)
      GREATEST(
        COALESCE(ck.avg_credit_payment_days::int, 0),
        COALESCE(
          CASE WHEN ist.oldest_open_date IS NOT NULL
               THEN (v_today - ist.oldest_open_date) END, 0
        )
      )                                                                AS new_payment_ref_days,
      COALESCE(ist.open_60d_plus_count,  0)                           AS new_open_60d_count,
      COALESCE(ist.open_60d_plus_amount, 0)                           AS new_open_60d_amount,
      -- días desde última visita
      CASE WHEN ck.last_visit_date IS NOT NULL
           THEN (v_today - ck.last_visit_date) ELSE NULL END           AS new_days_since_visit,
      co.visit_alert_days,
      ck.avg_days_between_orders
    FROM public.client_kpis ck
    JOIN public.companies co ON co.id = ck.company_id
    LEFT JOIN invoice_stats ist
           ON ist.client_id  = ck.client_id
          AND ist.company_id = ck.company_id
  )
  UPDATE public.client_kpis ck
  SET
    days_since_last_order  = c.new_days_since_last_order,

    payment_reference_days = c.new_payment_ref_days,
    open_60d_plus_count    = c.new_open_60d_count,
    open_60d_plus_amount   = c.new_open_60d_amount,

    payment_rating = CASE
      WHEN c.new_payment_ref_days > 90 THEN 'riesgoso'
      WHEN c.new_payment_ref_days > 60 THEN 'regular'
      ELSE 'bueno'
    END,

    days_since_last_visit  = c.new_days_since_visit,

    visit_alert_status = CASE
      WHEN c.new_days_since_visit IS NULL
           OR c.new_days_since_visit > c.visit_alert_days
      THEN
        CASE
          WHEN COALESCE(c.new_days_since_last_order, 999)
               > COALESCE(c.avg_days_between_orders::int, 60)
          THEN 'critico'
          ELSE 'por_visitar'
        END
      ELSE 'al_dia'
    END,

    updated_at = now()
  FROM computed c
  WHERE c.client_id = ck.client_id;
END;
$$;

-- ------------------------------------------------------------
-- 10. PERMISOS DE EJECUCIÓN DE FUNCIONES
-- ------------------------------------------------------------
-- refresh_daily_aging_kpis recalcula TODAS las empresas:
-- solo puede ejecutarla el backend (service_role), nunca un usuario.
REVOKE EXECUTE ON FUNCTION public.refresh_daily_aging_kpis() FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.refresh_daily_aging_kpis() TO service_role;

-- handle_new_user solo la usa el trigger
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- RPCs de consulta: solo usuarios autenticados (no anónimos)
REVOKE EXECUTE ON FUNCTION public.search_clients_cascade(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.search_clients_cascade(uuid, text) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.get_vendor_sales_filtered(uuid, text, text, date, date, text, text, text, text, text, int, int) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_vendor_sales_filtered(uuid, text, text, date, date, text, text, text, text, text, int, int) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.get_client_visit_metrics(uuid, uuid, date, date) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_client_visit_metrics(uuid, uuid, date, date) TO authenticated, service_role;

-- ============================================================
-- FIN DEL SCHEMA — kpi v10.0
-- ============================================================
-- POST-INSTALACIÓN (ejecutar manualmente en SQL Editor de Supabase):
--
-- INSERT INTO public.app_settings (key, value)
-- VALUES ('superadmin_email', 'TU_CORREO@DOMINIO.COM')
-- ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
-- ============================================================
