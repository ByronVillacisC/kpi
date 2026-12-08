// ============================================================
// PLATAFORMA "kpi" — Tipos TypeScript de la Base de Datos
// Generados manualmente a partir del schema V10.0
// ============================================================

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

// ---- Shapes para campos JSONB en client_kpis ----

export interface TopProductItem {
  contifico_id: string
  sku: string
  name: string
  brand_clean: string
  category_clean: string
  quantity: number
  net_amount: number
  pct: number
}

export interface TopBrandItem {
  brand_clean: string
  distinct_products: number
  quantity: number
  net_amount: number
  pct: number
}

export interface TopCategoryItem {
  category_clean: string
  quantity: number
  net_amount: number
  pct: number
}

// ---- Database interface (para Supabase client typing) ----

export interface Database {
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          value: string
          updated_at: string
        }
        Insert: {
          key: string
          value: string
          updated_at?: string
        }
        Update: {
          key?: string
          value?: string
          updated_at?: string
        }
        Relationships: []
      }

      companies: {
        Row: {
          id: string
          name: string
          ruc: string
          encrypted_api_key: string
          api_key_iv: string
          api_key_tag: string
          visit_alert_days: number
          is_active: boolean
          is_syncing: boolean
          sync_locked_at: string | null
          last_synced_at: string | null
          sync_cursor_date: string | null
          historical_cursor_date: string | null
          historical_completed: boolean
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          ruc: string
          encrypted_api_key: string
          api_key_iv: string
          api_key_tag: string
          visit_alert_days?: number
          is_active?: boolean
          is_syncing?: boolean
          sync_locked_at?: string | null
          last_synced_at?: string | null
          sync_cursor_date?: string | null
          historical_cursor_date?: string | null
          historical_completed?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          ruc?: string
          encrypted_api_key?: string
          api_key_iv?: string
          api_key_tag?: string
          visit_alert_days?: number
          is_active?: boolean
          is_syncing?: boolean
          sync_locked_at?: string | null
          last_synced_at?: string | null
          sync_cursor_date?: string | null
          historical_cursor_date?: string | null
          historical_completed?: boolean
          created_at?: string
        }
        Relationships: []
      }

      profiles: {
        Row: {
          id: string
          company_id: string | null
          role: 'superadmin' | 'admin' | 'vendor'
          contifico_vendor_id: string | null
          full_name: string
          email: string
          created_at: string
        }
        Insert: {
          id: string
          company_id?: string | null
          role: 'superadmin' | 'admin' | 'vendor'
          contifico_vendor_id?: string | null
          full_name: string
          email: string
          created_at?: string
        }
        Update: {
          id?: string
          company_id?: string | null
          role?: 'superadmin' | 'admin' | 'vendor'
          contifico_vendor_id?: string | null
          full_name?: string
          email?: string
          created_at?: string
        }
        Relationships: []
      }

      contifico_vendors: {
        Row: {
          id: string
          company_id: string
          contifico_id: string
          name: string
          identification: string | null
        }
        Insert: {
          id?: string
          company_id: string
          contifico_id: string
          name: string
          identification?: string | null
        }
        Update: {
          id?: string
          company_id?: string
          contifico_id?: string
          name?: string
          identification?: string | null
        }
        Relationships: []
      }

      clients: {
        Row: {
          id: string
          company_id: string
          contifico_id: string
          ruc: string | null
          business_name: string
          city: string | null
          address: string | null
          phone: string | null
          email: string | null
          assigned_vendor_id: string | null
          credit_limit: number | null
        }
        Insert: {
          id?: string
          company_id: string
          contifico_id: string
          ruc?: string | null
          business_name: string
          city?: string | null
          address?: string | null
          phone?: string | null
          email?: string | null
          assigned_vendor_id?: string | null
          credit_limit?: number | null
        }
        Update: {
          id?: string
          company_id?: string
          contifico_id?: string
          ruc?: string | null
          business_name?: string
          city?: string | null
          address?: string | null
          phone?: string | null
          email?: string | null
          assigned_vendor_id?: string | null
          credit_limit?: number | null
        }
        Relationships: []
      }

      products: {
        Row: {
          id: string
          company_id: string
          contifico_id: string
          sku: string | null
          name: string
          brand_clean: string
          category_clean: string
          unit_price: number | null
        }
        Insert: {
          id?: string
          company_id: string
          contifico_id: string
          sku?: string | null
          name: string
          brand_clean?: string
          category_clean?: string
          unit_price?: number | null
        }
        Update: {
          id?: string
          company_id?: string
          contifico_id?: string
          sku?: string | null
          name?: string
          brand_clean?: string
          category_clean?: string
          unit_price?: number | null
        }
        Relationships: []
      }

      invoices: {
        Row: {
          id: string
          company_id: string
          contifico_id: string
          doc_type: 'FAC' | 'NCT'
          doc_number: string | null
          issue_date: string
          due_date: string | null
          client_id: string
          doc_vendor_id: string | null
          assigned_vendor_id: string | null
          total_with_vat: number
          is_credit: boolean
          balance_due: number
        }
        Insert: {
          id?: string
          company_id: string
          contifico_id: string
          doc_type: 'FAC' | 'NCT'
          doc_number?: string | null
          issue_date: string
          due_date?: string | null
          client_id: string
          doc_vendor_id?: string | null
          assigned_vendor_id?: string | null
          total_with_vat?: number
          is_credit?: boolean
          balance_due?: number
        }
        Update: {
          id?: string
          company_id?: string
          contifico_id?: string
          doc_type?: 'FAC' | 'NCT'
          doc_number?: string | null
          issue_date?: string
          due_date?: string | null
          client_id?: string
          doc_vendor_id?: string | null
          assigned_vendor_id?: string | null
          total_with_vat?: number
          is_credit?: boolean
          balance_due?: number
        }
        Relationships: []
      }

      invoice_items: {
        Row: {
          id: string
          company_id: string
          invoice_id: string
          product_id: string
          quantity: number
          line_total_with_vat: number
        }
        Insert: {
          id?: string
          company_id: string
          invoice_id: string
          product_id: string
          quantity?: number
          line_total_with_vat?: number
        }
        Update: {
          id?: string
          company_id?: string
          invoice_id?: string
          product_id?: string
          quantity?: number
          line_total_with_vat?: number
        }
        Relationships: []
      }

      collections: {
        Row: {
          id: string
          company_id: string
          contifico_id: string
          invoice_id: string
          collection_date: string
          amount: number
        }
        Insert: {
          id?: string
          company_id: string
          contifico_id: string
          invoice_id: string
          collection_date: string
          amount?: number
        }
        Update: {
          id?: string
          company_id?: string
          contifico_id?: string
          invoice_id?: string
          collection_date?: string
          amount?: number
        }
        Relationships: []
      }

      client_visits: {
        Row: {
          id: string
          company_id: string
          client_id: string
          user_id: string
          client_request_id: string
          visit_date: string
          visit_timestamp: string
          outcome: 'atendido' | 'no_concretado' | 'no_contesta'
          address_text: string | null
          latitude: number | null
          longitude: number | null
          notes: string | null
        }
        Insert: {
          id?: string
          company_id: string
          client_id: string
          user_id: string
          client_request_id: string
          visit_date?: string
          visit_timestamp?: string
          outcome: 'atendido' | 'no_concretado' | 'no_contesta'
          address_text?: string | null
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
        }
        Update: {
          id?: string
          company_id?: string
          client_id?: string
          user_id?: string
          client_request_id?: string
          visit_date?: string
          visit_timestamp?: string
          outcome?: 'atendido' | 'no_concretado' | 'no_contesta'
          address_text?: string | null
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
        }
        Relationships: []
      }

      company_filter_options: {
        Row: {
          company_id: string
          cities: string[]
          brands: string[]
          categories: string[]
          updated_at: string
        }
        Insert: {
          company_id: string
          cities?: string[]
          brands?: string[]
          categories?: string[]
          updated_at?: string
        }
        Update: {
          company_id?: string
          cities?: string[]
          brands?: string[]
          categories?: string[]
          updated_at?: string
        }
        Relationships: []
      }

      sync_logs: {
        Row: {
          id: string
          company_id: string
          status: 'success' | 'error'
          records_processed: number
          error_message: string | null
          created_at: string
        }
        Insert: {
          id?: string
          company_id: string
          status: 'success' | 'error'
          records_processed?: number
          error_message?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          company_id?: string
          status?: 'success' | 'error'
          records_processed?: number
          error_message?: string | null
          created_at?: string
        }
        Relationships: []
      }

      client_kpis: {
        Row: {
          client_id: string
          company_id: string
          net_sales_all: number | null
          net_sales_90d: number | null
          order_count_all: number | null
          order_count_90d: number | null
          avg_ticket_all: number | null
          avg_ticket_90d: number | null
          max_ticket_all: number | null
          avg_days_between_orders: number | null
          days_since_last_order: number | null
          last_order_date: string | null
          cash_orders_count: number | null
          credit_orders_count: number | null
          avg_credit_payment_days: number | null
          payment_reference_days: number | null
          payment_rating: 'bueno' | 'regular' | 'riesgoso'
          open_60d_plus_count: number | null
          open_60d_plus_amount: number | null
          current_balance_due: number | null
          visits_total_all: number | null
          visits_attended_all: number | null
          visits_not_closed_all: number | null
          visits_no_answer_all: number | null
          contact_rate_pct: number | null
          visit_to_sale_conversion_pct: number | null
          last_visit_date: string | null
          days_since_last_visit: number | null
          visit_alert_status: 'al_dia' | 'por_visitar' | 'critico'
          top_products_all: TopProductItem[]
          top_products_90d: TopProductItem[]
          top_brands_all: TopBrandItem[]
          top_brands_90d: TopBrandItem[]
          top_categories_all: TopCategoryItem[]
          top_categories_90d: TopCategoryItem[]
          price_tier: 'low' | 'mid' | 'high'
          updated_at: string
        }
        Insert: {
          client_id: string
          company_id: string
          net_sales_all?: number | null
          net_sales_90d?: number | null
          order_count_all?: number | null
          order_count_90d?: number | null
          avg_ticket_all?: number | null
          avg_ticket_90d?: number | null
          max_ticket_all?: number | null
          avg_days_between_orders?: number | null
          days_since_last_order?: number | null
          last_order_date?: string | null
          cash_orders_count?: number | null
          credit_orders_count?: number | null
          avg_credit_payment_days?: number | null
          payment_reference_days?: number | null
          payment_rating?: 'bueno' | 'regular' | 'riesgoso'
          open_60d_plus_count?: number | null
          open_60d_plus_amount?: number | null
          current_balance_due?: number | null
          visits_total_all?: number | null
          visits_attended_all?: number | null
          visits_not_closed_all?: number | null
          visits_no_answer_all?: number | null
          contact_rate_pct?: number | null
          visit_to_sale_conversion_pct?: number | null
          last_visit_date?: string | null
          days_since_last_visit?: number | null
          visit_alert_status?: 'al_dia' | 'por_visitar' | 'critico'
          top_products_all?: TopProductItem[]
          top_products_90d?: TopProductItem[]
          top_brands_all?: TopBrandItem[]
          top_brands_90d?: TopBrandItem[]
          top_categories_all?: TopCategoryItem[]
          top_categories_90d?: TopCategoryItem[]
          price_tier?: 'low' | 'mid' | 'high'
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['client_kpis']['Insert']>
        Relationships: []
      }
    }

    Views: Record<string, never>

    Functions: {
      search_clients_cascade: {
        Args: { p_company_id: string; p_query: string }
        Returns: Array<{
          id: string
          business_name: string
          ruc: string | null
          city: string | null
          visit_alert_status: string
        }>
      }
      get_vendor_sales_filtered: {
        Args: {
          p_company_id: string
          p_vendor_mode?: string
          p_vendor_contifico_id?: string | null
          p_start_date?: string | null
          p_end_date?: string | null
          p_city?: string | null
          p_brand?: string | null
          p_category?: string | null
          p_payment_rating?: string | null
          p_visit_alert_status?: string | null
          p_page?: number
          p_page_size?: number
        }
        Returns: Json
      }
      get_client_visit_metrics: {
        Args: {
          p_company_id: string
          p_client_id: string
          p_start_date?: string | null
          p_end_date?: string | null
        }
        Returns: Json
      }
      refresh_daily_aging_kpis: {
        Args: Record<string, never>
        Returns: undefined
      }
      get_my_company_id: { Args: Record<string, never>; Returns: string }
      get_my_role:       { Args: Record<string, never>; Returns: string }
      is_superadmin:     { Args: Record<string, never>; Returns: boolean }
      get_my_contifico_vendor_id: { Args: Record<string, never>; Returns: string | null }
    }

    Enums:   Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

// ---- Helpers de tipo ----

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row']

export type TablesInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert']

export type TablesUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update']

// ---- Alias de fila ----

export type AppSettings        = Tables<'app_settings'>
export type Company            = Tables<'companies'>
export type Profile            = Tables<'profiles'>
export type ContificoVendor    = Tables<'contifico_vendors'>
export type Client             = Tables<'clients'>
export type Product            = Tables<'products'>
export type Invoice            = Tables<'invoices'>
export type InvoiceItem        = Tables<'invoice_items'>
export type Collection         = Tables<'collections'>
export type ClientVisit        = Tables<'client_visits'>
export type CompanyFilterOpts  = Tables<'company_filter_options'>
export type SyncLog            = Tables<'sync_logs'>
export type ClientKpis         = Tables<'client_kpis'>

// ---- Tipos de retorno de RPCs ----

export type ClientSearchResult = {
  id: string
  business_name: string
  ruc: string | null
  city: string | null
  visit_alert_status: 'al_dia' | 'por_visitar' | 'critico'
}

export type VendorSalesPaymentHealth = {
  bueno: number
  regular: number
  riesgoso: number
}

export type VendorSalesSummary = {
  total_net_sales: number
  total_gross_sales: number
  total_credit_notes: number
  total_invoices: number
  active_clients: number
  avg_ticket: number
  payment_health: VendorSalesPaymentHealth
}

export type VendorSalesClientRow = {
  id: string
  business_name: string
  ruc: string | null
  city: string | null
  doc_vendor_id: string | null
  assigned_vendor_id: string | null
  net_sales: number
  gross_sales: number
  credit_notes: number
  invoice_count: number
  avg_ticket: number
  last_order_date: string | null
  payment_rating: 'bueno' | 'regular' | 'riesgoso'
  payment_reference_days: number
  visit_alert_status: 'al_dia' | 'por_visitar' | 'critico'
  days_since_last_visit: number | null
}

export type VendorSalesResult = {
  summary: VendorSalesSummary
  total_rows: number
  clients: VendorSalesClientRow[]
}

export type VisitKpis = {
  visits_total: number
  attended: number
  not_closed: number
  no_answer: number
  contact_rate_pct: number
  conversion_pct: number
}

export type VisitRow = {
  id: string
  visit_date: string
  visit_timestamp: string
  outcome: 'atendido' | 'no_concretado' | 'no_contesta'
  vendor_name: string
  address_text: string | null
  latitude: number | null
  longitude: number | null
  notes: string | null
  has_sale_within_7d: boolean
}

export type VisitMetricsResult = {
  kpis: VisitKpis
  visits: VisitRow[]
}
