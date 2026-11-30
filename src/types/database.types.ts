// Mirrors supabase/migrations. Regenerate after every schema change:
//   npx supabase gen types typescript --project-id <project-ref> --schema public > src/types/database.types.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          role: Database["public"]["Enums"]["user_role"];
          full_name: string;
          email: string;
          phone: string | null;
          address: string | null;
          postal_code: string | null;
          referral_source: Database["public"]["Enums"]["referral_source"] | null;
          privacy_consent_at: string | null;
          deletion_requested_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          role?: Database["public"]["Enums"]["user_role"];
          full_name?: string;
          email: string;
          phone?: string | null;
          address?: string | null;
          postal_code?: string | null;
          referral_source?: Database["public"]["Enums"]["referral_source"] | null;
          privacy_consent_at?: string | null;
          deletion_requested_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          role?: Database["public"]["Enums"]["user_role"];
          full_name?: string;
          email?: string;
          phone?: string | null;
          address?: string | null;
          postal_code?: string | null;
          referral_source?: Database["public"]["Enums"]["referral_source"] | null;
          privacy_consent_at?: string | null;
          deletion_requested_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      students: {
        Row: {
          id: string;
          parent_id: string;
          first_name: string;
          last_name: string;
          grade_level: Database["public"]["Enums"]["grade_level"];
          math_track: Database["public"]["Enums"]["math_track"] | null;
          subjects: Database["public"]["Enums"]["subject"][];
          school: string | null;
          email: string | null;
          user_id: string | null;
          difficulties: string | null;
          goals: string | null;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          parent_id?: string;
          first_name: string;
          last_name: string;
          grade_level: Database["public"]["Enums"]["grade_level"];
          math_track?: Database["public"]["Enums"]["math_track"] | null;
          subjects: Database["public"]["Enums"]["subject"][];
          school?: string | null;
          email?: string | null;
          user_id?: string | null;
          difficulties?: string | null;
          goals?: string | null;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          parent_id?: string;
          first_name?: string;
          last_name?: string;
          grade_level?: Database["public"]["Enums"]["grade_level"];
          math_track?: Database["public"]["Enums"]["math_track"] | null;
          subjects?: Database["public"]["Enums"]["subject"][];
          school?: string | null;
          email?: string | null;
          user_id?: string | null;
          difficulties?: string | null;
          goals?: string | null;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "students_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      app_settings: {
        Row: {
          id: boolean;
          interac_email: string;
          session_price_cents: number;
          booking_min_notice_hours: number;
          cancellation_window_hours: number;
          booking_horizon_days: number;
          travel_buffer_minutes: number;
          travel_fee_cents: number;
          in_person_postal_prefixes: string[];
          daily_limit_minutes: number;
          late_cancellation_fee_percent: number;
          online_meeting_url: string | null;
          in_person_address: string | null;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          interac_email: string;
          session_price_cents: number;
          booking_min_notice_hours?: number;
          cancellation_window_hours?: number;
          booking_horizon_days?: number;
          travel_buffer_minutes?: number;
          travel_fee_cents?: number;
          in_person_postal_prefixes?: string[];
          daily_limit_minutes?: number;
          late_cancellation_fee_percent?: number;
          online_meeting_url?: string | null;
          in_person_address?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          interac_email?: string;
          session_price_cents?: number;
          booking_min_notice_hours?: number;
          cancellation_window_hours?: number;
          booking_horizon_days?: number;
          travel_buffer_minutes?: number;
          travel_fee_cents?: number;
          in_person_postal_prefixes?: string[];
          daily_limit_minutes?: number;
          late_cancellation_fee_percent?: number;
          online_meeting_url?: string | null;
          in_person_address?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      availability_rules: {
        Row: {
          id: string;
          weekday: number;
          start_time: string;
          end_time: string;
          allowed_modes: Database["public"]["Enums"]["session_mode"][];
          valid_from: string;
          valid_until: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          weekday: number;
          start_time: string;
          end_time: string;
          allowed_modes?: Database["public"]["Enums"]["session_mode"][];
          valid_from?: string;
          valid_until?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          weekday?: number;
          start_time?: string;
          end_time?: string;
          allowed_modes?: Database["public"]["Enums"]["session_mode"][];
          valid_from?: string;
          valid_until?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      availability_blocks: {
        Row: {
          id: string;
          starts_at: string;
          ends_at: string;
          reason: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          starts_at: string;
          ends_at: string;
          reason?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          starts_at?: string;
          ends_at?: string;
          reason?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      sessions: {
        Row: {
          id: string;
          student_id: string;
          parent_id: string;
          starts_at: string;
          ends_at: string;
          mode: Database["public"]["Enums"]["session_mode"];
          status: Database["public"]["Enums"]["session_status"];
          payment_status: Database["public"]["Enums"]["payment_status"];
          price_cents: number;
          paid_at: string | null;
          parent_message: string | null;
          meeting_url: string | null;
          location: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          cancellation_reason: string | null;
          cancellation_fee_cents: number | null;
          travel_fee_cents: number;
          amount_due_cents: number;
          reminder_sent_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          parent_id: string;
          starts_at: string;
          ends_at: string;
          mode: Database["public"]["Enums"]["session_mode"];
          status?: Database["public"]["Enums"]["session_status"];
          payment_status?: Database["public"]["Enums"]["payment_status"];
          price_cents: number;
          paid_at?: string | null;
          parent_message?: string | null;
          meeting_url?: string | null;
          location?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          cancellation_reason?: string | null;
          cancellation_fee_cents?: number | null;
          travel_fee_cents?: number;
          reminder_sent_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          parent_id?: string;
          starts_at?: string;
          ends_at?: string;
          mode?: Database["public"]["Enums"]["session_mode"];
          status?: Database["public"]["Enums"]["session_status"];
          payment_status?: Database["public"]["Enums"]["payment_status"];
          price_cents?: number;
          paid_at?: string | null;
          parent_message?: string | null;
          meeting_url?: string | null;
          location?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          cancellation_reason?: string | null;
          cancellation_fee_cents?: number | null;
          travel_fee_cents?: number;
          reminder_sent_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sessions_student_parent_fk";
            columns: ["student_id", "parent_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id", "parent_id"];
          },
          {
            foreignKeyName: "sessions_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      session_reports: {
        Row: {
          id: string;
          session_id: string;
          summary: string;
          topics_covered: string | null;
          homework: string | null;
          next_steps: string | null;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          summary: string;
          topics_covered?: string | null;
          homework?: string | null;
          next_steps?: string | null;
          published_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          summary?: string;
          topics_covered?: string | null;
          homework?: string | null;
          next_steps?: string | null;
          published_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_reports_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: true;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      exams: {
        Row: {
          id: string;
          student_id: string;
          parent_id: string;
          kind: Database["public"]["Enums"]["exam_kind"];
          subject: Database["public"]["Enums"]["subject"] | null;
          title: string;
          exam_date: string;
          start_time: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          parent_id?: string;
          kind?: Database["public"]["Enums"]["exam_kind"];
          subject?: Database["public"]["Enums"]["subject"] | null;
          title: string;
          exam_date: string;
          start_time?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          parent_id?: string;
          kind?: Database["public"]["Enums"]["exam_kind"];
          subject?: Database["public"]["Enums"]["subject"] | null;
          title?: string;
          exam_date?: string;
          start_time?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exams_student_parent_fk";
            columns: ["student_id", "parent_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id", "parent_id"];
          },
        ];
      };
      documents: {
        Row: {
          id: string;
          student_id: string;
          parent_id: string;
          storage_path: string;
          file_name: string;
          mime_type: string | null;
          size_bytes: number;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          parent_id?: string;
          storage_path: string;
          file_name: string;
          mime_type?: string | null;
          size_bytes: number;
          note?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          parent_id?: string;
          storage_path?: string;
          file_name?: string;
          mime_type?: string | null;
          size_bytes?: number;
          note?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "documents_student_parent_fk";
            columns: ["student_id", "parent_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id", "parent_id"];
          },
        ];
      };
      google_integration: {
        Row: {
          id: boolean;
          refresh_token: string;
          google_email: string | null;
          calendar_id: string;
          connected_at: string;
        };
        Insert: {
          id?: boolean;
          refresh_token: string;
          google_email?: string | null;
          calendar_id?: string;
          connected_at?: string;
        };
        Update: {
          id?: boolean;
          refresh_token?: string;
          google_email?: string | null;
          calendar_id?: string;
          connected_at?: string;
        };
        Relationships: [];
      };
      student_invites: {
        Row: {
          id: string;
          student_id: string;
          email: string;
          token_hash: string;
          created_at: string;
          expires_at: string;
          accepted_at: string | null;
        };
        Insert: {
          id?: string;
          student_id: string;
          email: string;
          token_hash: string;
          created_at?: string;
          expires_at?: string;
          accepted_at?: string | null;
        };
        Update: {
          id?: string;
          student_id?: string;
          email?: string;
          token_hash?: string;
          created_at?: string;
          expires_at?: string;
          accepted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "student_invites_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_student: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      my_student_id: {
        Args: Record<PropertyKey, never>;
        Returns: string | null;
      };
      my_student_parent_id: {
        Args: Record<PropertyKey, never>;
        Returns: string | null;
      };
      my_family: {
        Args: Record<PropertyKey, never>;
        Returns: {
          parent_id: string;
          full_name: string;
          email: string;
          phone: string | null;
          address: string | null;
          postal_code: string | null;
        }[];
      };
      create_student_invite: {
        Args: { p_student_id: string };
        Returns: string;
      };
      get_student_invite: {
        Args: { p_token: string };
        Returns: { student_first_name: string; email: string }[];
      };
      claim_student_invite: {
        Args: { p_token: string };
        Returns: string;
      };
      revoke_student_access: {
        Args: { p_student_id: string };
        Returns: undefined;
      };
      google_integration_status: {
        Args: Record<PropertyKey, never>;
        Returns: { google_email: string | null; connected_at: string }[];
      };
      accept_privacy_policy: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      request_account_deletion: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      get_available_starts: {
        Args: { p_from: string; p_to: string; p_ignore_session?: string | null };
        Returns: {
          slot_start: string;
          max_minutes_online: number;
          max_minutes_in_person: number;
        }[];
      };
      book_sessions: {
        Args: {
          p_student_id: string;
          p_sessions: Json;
          p_parent_message?: string | null;
        };
        Returns: Database["public"]["Tables"]["sessions"]["Row"][];
      };
      cancel_session: {
        Args: { p_session_id: string; p_reason?: string | null; p_accept_late_fee?: boolean };
        Returns: Database["public"]["Tables"]["sessions"]["Row"];
      };
      reschedule_session: {
        Args: {
          p_session_id: string;
          p_new_starts_at: string;
          p_mode?: Database["public"]["Enums"]["session_mode"] | null;
        };
        Returns: Database["public"]["Tables"]["sessions"]["Row"];
      };
    };
    Enums: {
      user_role: "parent" | "admin" | "student";
      grade_level: "sec1" | "sec2" | "sec3" | "sec4" | "sec5" | "cegep";
      math_track: "cst" | "ts" | "sn";
      subject:
        | "math"
        | "science_tech"
        | "physics"
        | "chemistry"
        | "cegep_calc_diff"
        | "cegep_calc_int"
        | "cegep_linear_algebra"
        | "cegep_mechanics"
        | "cegep_electricity_magnetism"
        | "cegep_chemistry";
      session_mode: "online" | "in_person";
      session_status: "booked" | "completed" | "cancelled" | "no_show";
      payment_status: "pending" | "paid";
      referral_source: "facebook" | "word_of_mouth" | "google" | "other";
      exam_kind: "exam" | "test" | "project";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];
