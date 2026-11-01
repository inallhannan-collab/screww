export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      contractor_project_experiences: {
        Row: {
          client_name: string | null
          client_phone: string | null
          contractor_id: string
          created_at: string
          description: string | null
          end_month: number | null
          end_year: number | null
          id: string
          is_ongoing: boolean
          project_budget: number | null
          project_images: string[] | null
          project_location: string | null
          project_title: string
          project_type: string
          start_month: number
          start_year: number
          updated_at: string
        }
        Insert: {
          client_name?: string | null
          client_phone?: string | null
          contractor_id: string
          created_at?: string
          description?: string | null
          end_month?: number | null
          end_year?: number | null
          id?: string
          is_ongoing?: boolean
          project_budget?: number | null
          project_images?: string[] | null
          project_location?: string | null
          project_title: string
          project_type?: string
          start_month: number
          start_year: number
          updated_at?: string
        }
        Update: {
          client_name?: string | null
          client_phone?: string | null
          contractor_id?: string
          created_at?: string
          description?: string | null
          end_month?: number | null
          end_year?: number | null
          id?: string
          is_ongoing?: boolean
          project_budget?: number | null
          project_images?: string[] | null
          project_location?: string | null
          project_title?: string
          project_type?: string
          start_month?: number
          start_year?: number
          updated_at?: string
        }
        Relationships: []
      }
      contractor_portfolio: {
        Row: {
          contractor_id: string
          created_at: string
          description: string | null
          id: string
          image_url: string
          is_before: boolean | null
          title: string
        }
        Insert: {
          contractor_id: string
          created_at?: string
          description?: string | null
          id?: string
          image_url: string
          is_before?: boolean | null
          title?: string
        }
        Update: {
          contractor_id?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string
          is_before?: boolean | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_portfolio_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractor_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contractor_profiles: {
        Row: {
          aadhar_number: string | null
          address: string | null
          approval_status: string
          areas_served: string[] | null
          banner_url: string | null
          bio: string | null
          business_name: string
          business_registration_url: string | null
          category: Database["public"]["Enums"]["contractor_category"]
          city: string | null
          created_at: string
          govt_id_url: string | null
          id: string
          is_verified: boolean | null
          onboarding_completed: boolean | null
          portfolio_images: string[] | null
          pricing_max: number | null
          pricing_min: number | null
          pricing_unit: string | null
          reference_contacts: Json | null
          reference_details: string | null
          trust_score: number | null
          updated_at: string
          user_id: string
          verification_level: number | null
          years_experience: number | null
        }
        Insert: {
          aadhar_number?: string | null
          address?: string | null
          approval_status?: string
          areas_served?: string[] | null
          banner_url?: string | null
          bio?: string | null
          business_name?: string
          business_registration_url?: string | null
          category?: Database["public"]["Enums"]["contractor_category"]
          city?: string | null
          created_at?: string
          govt_id_url?: string | null
          id?: string
          is_verified?: boolean | null
          onboarding_completed?: boolean | null
          portfolio_images?: string[] | null
          pricing_max?: number | null
          pricing_min?: number | null
          pricing_unit?: string | null
          reference_contacts?: Json | null
          reference_details?: string | null
          trust_score?: number | null
          updated_at?: string
          user_id: string
          verification_level?: number | null
          years_experience?: number | null
        }
        Update: {
          aadhar_number?: string | null
          address?: string | null
          approval_status?: string
          areas_served?: string[] | null
          banner_url?: string | null
          bio?: string | null
          business_name?: string
          business_registration_url?: string | null
          category?: Database["public"]["Enums"]["contractor_category"]
          city?: string | null
          created_at?: string
          govt_id_url?: string | null
          id?: string
          is_verified?: boolean | null
          onboarding_completed?: boolean | null
          portfolio_images?: string[] | null
          pricing_max?: number | null
          pricing_min?: number | null
          pricing_unit?: string | null
          reference_contacts?: Json | null
          reference_details?: string | null
          trust_score?: number | null
          updated_at?: string
          user_id?: string
          verification_level?: number | null
          years_experience?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          budget_range: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          is_blocked: boolean
          is_suspicious: boolean
          location: string | null
          phone: string | null
          project_type: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          budget_range?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          is_blocked?: boolean
          is_suspicious?: boolean
          location?: string | null
          phone?: string | null
          project_type?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          budget_range?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          is_blocked?: boolean
          is_suspicious?: boolean
          location?: string | null
          phone?: string | null
          project_type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      project_requests: {
        Row: {
          contractor_id: string
          created_at: string
          description: string | null
          end_date: string | null
          homeowner_id: string
          id: string
          price_estimate: number | null
          start_date: string | null
          status: string
          title: string
          updated_at: string
          customer_name: string | null
          customer_email: string | null
          customer_phone: string | null
        }
        Insert: {
          contractor_id: string
          created_at?: string
          description?: string | null
          end_date?: string | null
          homeowner_id: string
          id?: string
          price_estimate?: number | null
          start_date?: string | null
          status: string
          title: string
          updated_at?: string
          customer_name?: string | null
          customer_email?: string | null
          customer_phone?: string | null
        }
        Update: {
          contractor_id?: string
          created_at?: string
          description?: string | null
          end_date?: string | null
          homeowner_id?: string
          id?: string
          price_estimate?: number | null
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
          customer_name?: string | null
          customer_email?: string | null
          customer_phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_requests_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractor_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_requests_homeowner_id_fkey"
            columns: ["homeowner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      }
      contractor_reviews: {
        Row: {
          contractor_id: string
          created_at: string
          feedback: string | null
          homeowner_id: string
          id: string
          project_request_id: string | null
          rating: number
        }
        Insert: {
          contractor_id: string
          created_at?: string
          feedback?: string | null
          homeowner_id: string
          id?: string
          project_request_id?: string | null
          rating: number
        }
        Update: {
          contractor_id?: string
          created_at?: string
          feedback?: string | null
          homeowner_id?: string
          id?: string
          project_request_id?: string | null
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "contractor_reviews_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractor_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_reviews_homeowner_id_fkey"
            columns: ["homeowner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_reviews_project_request_id_fkey"
            columns: ["project_request_id"]
            isOneToOne: true
            referencedRelation: "project_requests"
            referencedColumns: ["id"]
          }
        ]
      }
      supplier_profiles: {
        Row: {
          approval_status: string
          business_name: string
          business_photo_url: string | null
          bio: string | null
          areas_served: string[] | null
          created_at: string
          delivery_time: string | null
          display_photo_url: string | null
          id: string
          is_verified: boolean | null
          location: string | null
          logo_url: string | null
          onboarding_completed: boolean | null
          portfolio_images: string[] | null
          phone: string | null
          updated_at: string
          user_id: string
          verification_docs_url: string | null
        }
        Insert: {
          approval_status?: string
          business_name?: string
          business_photo_url?: string | null
          created_at?: string
          display_photo_url?: string | null
          id?: string
          is_verified?: boolean | null
          location?: string | null
          logo_url?: string | null
          onboarding_completed?: boolean | null
          portfolio_images?: string[] | null
          phone?: string | null
          updated_at?: string
          user_id: string
          verification_docs_url?: string | null
        }
        Update: {
          approval_status?: string
          business_name?: string
          business_photo_url?: string | null
          created_at?: string
          delivery_time?: string | null
          display_photo_url?: string | null
          id?: string
          is_verified?: boolean | null
          location?: string | null
          logo_url?: string | null
          onboarding_completed?: boolean | null
          portfolio_images?: string[] | null
          phone?: string | null
          updated_at?: string
          user_id?: string
          verification_docs_url?: string | null
        }
        Relationships: []
      }
      supplier_materials: {
        Row: {
          created_at: string
          id: string
          is_out_of_stock: boolean | null
          name: string
          supplier_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_out_of_stock?: boolean | null
          name: string
          supplier_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_out_of_stock?: boolean | null
          name?: string
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_materials_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_requests: {
        Row: {
          created_at: string
          customer_id: string | null
          customer_name: string | null
          customer_email: string | null
          customer_phone: string | null
          id: string
          message: string | null
          status: string | null
          supplier_id: string
          type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          customer_email?: string | null
          customer_phone?: string | null
          id?: string
          message?: string | null
          status?: string | null
          supplier_id: string
          type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          customer_email?: string | null
          customer_phone?: string | null
          id?: string
          message?: string | null
          status?: string | null
          supplier_id?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_requests_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_reviews: {
        Row: {
          created_at: string
          feedback: string | null
          homeowner_id: string
          id: string
          rating: number
          supplier_id: string
          supplier_request_id: string
        }
        Insert: {
          created_at?: string
          feedback?: string | null
          homeowner_id: string
          id?: string
          rating: number
          supplier_id: string
          supplier_request_id: string
        }
        Update: {
          created_at?: string
          feedback?: string | null
          homeowner_id?: string
          id?: string
          rating?: number
          supplier_id?: string
          supplier_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_reviews_homeowner_id_fkey"
            columns: ["homeowner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_reviews_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_reviews_supplier_request_id_fkey"
            columns: ["supplier_request_id"]
            isOneToOne: true
            referencedRelation: "supplier_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      suspicious_activity_log: {
        Row: {
          activity_type: string
          created_at: string
          description: string | null
          id: string
          ip_address: string | null
          resolved: boolean
          user_id: string | null
        }
        Insert: {
          activity_type: string
          created_at?: string
          description?: string | null
          id?: string
          ip_address?: string | null
          resolved?: boolean
          user_id?: string | null
        }
        Update: {
          activity_type?: string
          created_at?: string
          description?: string | null
          id?: string
          ip_address?: string | null
          resolved?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      trust_score_components: {
        Row: {
          calculated_score: number | null
          contractor_id: string
          customer_reviews: number | null
          dispute_penalty: number | null
          id: string
          identity_verification: number | null
          on_time_completion: number | null
          portfolio_quality: number | null
          response_time: number | null
          updated_at: string
        }
        Insert: {
          calculated_score?: number | null
          contractor_id: string
          customer_reviews?: number | null
          dispute_penalty?: number | null
          id?: string
          identity_verification?: number | null
          on_time_completion?: number | null
          portfolio_quality?: number | null
          response_time?: number | null
          updated_at?: string
        }
        Update: {
          calculated_score?: number | null
          contractor_id?: string
          customer_reviews?: number | null
          dispute_penalty?: number | null
          id?: string
          identity_verification?: number | null
          on_time_completion?: number | null
          portfolio_quality?: number | null
          response_time?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trust_score_components_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: true
            referencedRelation: "contractor_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      job_posts: {
        Row: {
          id: string
          homeowner_id: string
          homeowner_name: string | null
          homeowner_phone: string | null
          title: string
          description: string | null
          trade_needed: string
          city: string
          budget_range: string | null
          urgency: string | null
          post_type: string | null
          visibility: string | null
          status: string
          interested_count: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          homeowner_id?: string | null
          homeowner_name?: string | null
          homeowner_phone?: string | null
          title: string
          description?: string | null
          trade_needed?: string
          city?: string
          budget_range?: string | null
          urgency?: string | null
          post_type?: string | null
          visibility?: string | null
          status?: string
          interested_count?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          homeowner_id?: string | null
          homeowner_name?: string | null
          homeowner_phone?: string | null
          title?: string
          description?: string | null
          trade_needed?: string
          city?: string
          budget_range?: string | null
          urgency?: string | null
          post_type?: string | null
          visibility?: string | null
          status?: string
          interested_count?: number | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      job_interests: {
        Row: {
          id: string
          job_id: string
          contractor_id: string
          message: string | null
          created_at: string
        }
        Insert: {
          id?: string
          job_id: string
          contractor_id: string
          message?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          job_id?: string
          contractor_id?: string
          message?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_interests_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_posts"
            referencedColumns: ["id"]
          }
        ]
      }
      notifications: {
        Row: {
          id: string
          user_id: string
          type: string
          title: string
          message: string
          link: string | null
          data: Json | null
          is_read: boolean
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          type: string
          title: string
          message: string
          link?: string | null
          data?: Json | null
          is_read?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          type?: string
          title?: string
          message?: string
          link?: string | null
          data?: Json | null
          is_read?: boolean
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      purge_test_launch_data: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
    }
    Enums: {
      app_role: "homeowner" | "contractor" | "admin" | "supplier"
      contractor_category:
        | "mason"
        | "carpenter"
        | "painter"
        | "electrician"
        | "plumber"
        | "interior_designer"
        | "architect"
        | "welder"
        | "tiler"
        | "roofer"
        | "general"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["homeowner", "contractor", "admin", "supplier"],
      contractor_category: [
        "mason",
        "carpenter",
        "painter",
        "electrician",
        "plumber",
        "interior_designer",
        "architect",
        "welder",
        "tiler",
        "roofer",
        "general",
      ],
    },
  },
} as const
