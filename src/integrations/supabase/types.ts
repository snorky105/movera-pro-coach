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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      activity_log: {
        Row: {
          action: string
          actor_id: string | null
          by_admin: boolean
          created_at: string
          detail: string | null
          entity_id: string | null
          id: number
          is_private: boolean
          subject_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          by_admin?: boolean
          created_at?: string
          detail?: string | null
          entity_id?: string | null
          id: number
          is_private?: boolean
          subject_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          by_admin?: boolean
          created_at?: string
          detail?: string | null
          entity_id?: string | null
          id?: number
          is_private?: boolean
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_errors: {
        Row: {
          fingerprint: string
          first_seen: string
          is_anonymous: boolean
          last_seen: string
          last_user_id: string | null
          message: string
          occurrences: number
          path: string | null
          source: string
          stack: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          fingerprint: string
          first_seen?: string
          is_anonymous: boolean
          last_seen?: string
          last_user_id?: string | null
          message: string
          occurrences?: number
          path?: string | null
          source: string
          stack?: string | null
          user_agent?: string | null
        }
        Update: {
          fingerprint?: string
          first_seen?: string
          is_anonymous?: boolean
          last_seen?: string
          last_user_id?: string | null
          message?: string
          occurrences?: number
          path?: string | null
          source?: string
          stack?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_errors_last_user_id_fkey"
            columns: ["last_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          athlete_id: string
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          duration_min: number
          id: string
          notes: string | null
          place: string | null
          professional_id: string
          starts_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          duration_min?: number
          id?: string
          notes?: string | null
          place?: string | null
          professional_id?: string
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          duration_min?: number
          id?: string
          notes?: string | null
          place?: string | null
          professional_id?: string
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assignment_invitations: {
        Row: {
          assignment_type: Database["public"]["Enums"]["assignment_type"]
          created_at: string
          created_by: string | null
          email: string
          expires_at: string
          id: string
          professional_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_type: Database["public"]["Enums"]["assignment_type"]
          created_at?: string
          created_by?: string | null
          email: string
          expires_at?: string
          id?: string
          professional_id: string
          updated_at?: string
        }
        Update: {
          assignment_type?: Database["public"]["Enums"]["assignment_type"]
          created_at?: string
          created_by?: string | null
          email?: string
          expires_at?: string
          id?: string
          professional_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_invitations_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      athlete_assignments: {
        Row: {
          assignment_type: Database["public"]["Enums"]["assignment_type"]
          athlete_id: string
          created_at: string
          created_by: string | null
          ended_at: string | null
          id: string
          initiated_by: Database["public"]["Enums"]["assignment_initiator"]
          invited_email: string | null
          professional_id: string
          started_at: string
          status: Database["public"]["Enums"]["assignment_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_type: Database["public"]["Enums"]["assignment_type"]
          athlete_id: string
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          id?: string
          initiated_by?: Database["public"]["Enums"]["assignment_initiator"]
          invited_email?: string | null
          professional_id: string
          started_at?: string
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
        }
        Update: {
          assignment_type?: Database["public"]["Enums"]["assignment_type"]
          athlete_id?: string
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          id?: string
          initiated_by?: Database["public"]["Enums"]["assignment_initiator"]
          invited_email?: string | null
          professional_id?: string
          started_at?: string
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "athlete_assignments_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_assignments_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      body_measurements: {
        Row: {
          arm_cm: number | null
          athlete_id: string
          body_fat_pct: number | null
          chest_cm: number | null
          created_at: string
          created_by: string | null
          hips_cm: number | null
          id: string
          measured_at: string
          muscle_mass_kg: number | null
          notes: string | null
          shared: boolean
          thigh_cm: number | null
          updated_at: string
          waist_cm: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          arm_cm?: number | null
          athlete_id: string
          body_fat_pct?: number | null
          chest_cm?: number | null
          created_at?: string
          created_by?: string | null
          hips_cm?: number | null
          id?: string
          measured_at?: string
          muscle_mass_kg?: number | null
          notes?: string | null
          shared?: boolean
          thigh_cm?: number | null
          updated_at?: string
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Update: {
          arm_cm?: number | null
          athlete_id?: string
          body_fat_pct?: number | null
          chest_cm?: number | null
          created_at?: string
          created_by?: string | null
          hips_cm?: number | null
          id?: string
          measured_at?: string
          muscle_mass_kg?: number | null
          notes?: string | null
          shared?: boolean
          thigh_cm?: number | null
          updated_at?: string
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "body_measurements_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_feeds: {
        Row: {
          created_at: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_feeds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      check_ins: {
        Row: {
          active_kcal: number | null
          adherence_pct: number | null
          athlete_id: string
          checkin_date: string
          created_at: string
          created_by: string | null
          energy_level: number | null
          field_sources: Json
          hrv_ms: number | null
          hunger_level: number | null
          id: string
          notes: string | null
          resting_hr: number | null
          shared: boolean
          sleep_hours: number | null
          sleep_quality: number | null
          soreness_level: number | null
          source: Database["public"]["Enums"]["data_source"]
          steps: number | null
          stress_level: number | null
          updated_at: string
          water_liters: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          active_kcal?: number | null
          adherence_pct?: number | null
          athlete_id: string
          checkin_date?: string
          created_at?: string
          created_by?: string | null
          energy_level?: number | null
          field_sources?: Json
          hrv_ms?: number | null
          hunger_level?: number | null
          id?: string
          notes?: string | null
          resting_hr?: number | null
          shared?: boolean
          sleep_hours?: number | null
          sleep_quality?: number | null
          soreness_level?: number | null
          source?: Database["public"]["Enums"]["data_source"]
          steps?: number | null
          stress_level?: number | null
          updated_at?: string
          water_liters?: number | null
          weight_kg?: number | null
        }
        Update: {
          active_kcal?: number | null
          adherence_pct?: number | null
          athlete_id?: string
          checkin_date?: string
          created_at?: string
          created_by?: string | null
          energy_level?: number | null
          field_sources?: Json
          hrv_ms?: number | null
          hunger_level?: number | null
          id?: string
          notes?: string | null
          resting_hr?: number | null
          shared?: boolean
          sleep_hours?: number | null
          sleep_quality?: number | null
          soreness_level?: number | null
          source?: Database["public"]["Enums"]["data_source"]
          steps?: number | null
          stress_level?: number | null
          updated_at?: string
          water_liters?: number | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "check_ins_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coaching_notes: {
        Row: {
          athlete_id: string
          content: string
          created_at: string
          created_by: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coaching_notes_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_exercises: {
        Row: {
          created_at: string
          id: string
          muscle_group: string
          name: string
          updated_at: string
          user_id: string
          video_path: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          muscle_group: string
          name: string
          updated_at?: string
          user_id: string
          video_path?: string | null
          video_url?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          muscle_group?: string
          name?: string
          updated_at?: string
          user_id?: string
          video_path?: string | null
          video_url?: string | null
        }
        Relationships: []
      }
      email_outbox: {
        Row: {
          actor_id: string
          assignment_id: string | null
          assignment_type: Database["public"]["Enums"]["assignment_type"]
          attempts: number
          created_at: string
          id: string
          invitation_id: string | null
          kind: string
          last_error: string | null
          next_attempt_at: string
          recipient_email: string | null
          recipient_id: string | null
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          assignment_id?: string | null
          assignment_type: Database["public"]["Enums"]["assignment_type"]
          attempts?: number
          created_at?: string
          id?: string
          invitation_id?: string | null
          kind: string
          last_error?: string | null
          next_attempt_at?: string
          recipient_email?: string | null
          recipient_id?: string | null
          sent_at?: string | null
          status?: string
        }
        Update: {
          actor_id?: string
          assignment_id?: string | null
          assignment_type?: Database["public"]["Enums"]["assignment_type"]
          attempts?: number
          created_at?: string
          id?: string
          invitation_id?: string | null
          kind?: string
          last_error?: string | null
          next_attempt_at?: string
          recipient_email?: string | null
          recipient_id?: string | null
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_outbox_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_outbox_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "athlete_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_outbox_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: false
            referencedRelation: "assignment_invitations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_outbox_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      food_diary_entries: {
        Row: {
          athlete_id: string
          carbs_g: number | null
          created_at: string
          created_by: string | null
          description: string
          entry_date: string
          fat_g: number | null
          id: string
          kcal: number | null
          meal_type: Database["public"]["Enums"]["meal_type"]
          notes: string | null
          protein_g: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          carbs_g?: number | null
          created_at?: string
          created_by?: string | null
          description: string
          entry_date?: string
          fat_g?: number | null
          id?: string
          kcal?: number | null
          meal_type?: Database["public"]["Enums"]["meal_type"]
          notes?: string | null
          protein_g?: number | null
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          carbs_g?: number | null
          created_at?: string
          created_by?: string | null
          description?: string
          entry_date?: string
          fat_g?: number | null
          id?: string
          kcal?: number | null
          meal_type?: Database["public"]["Enums"]["meal_type"]
          notes?: string | null
          protein_g?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_diary_entries_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          athlete_id: string
          content: string
          created_at: string
          created_by: string | null
          entry_date: string
          id: string
          mood: number | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          content: string
          created_at?: string
          created_by?: string | null
          entry_date?: string
          id?: string
          mood?: number | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          content?: string
          created_at?: string
          created_by?: string | null
          entry_date?: string
          id?: string
          mood?: number | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      macrocycles: {
        Row: {
          athlete_id: string
          created_at: string
          created_by: string | null
          goal: string | null
          id: string
          mesocycles: Json
          start_date: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          created_by?: string | null
          goal?: string | null
          id?: string
          mesocycles: Json
          start_date: string
          title: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          created_at?: string
          created_by?: string | null
          goal?: string | null
          id?: string
          mesocycles?: Json
          start_date?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "macrocycles_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          detail: string | null
          entity_id: string | null
          event_at: string | null
          id: string
          kind: string
          read_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          detail?: string | null
          entity_id?: string | null
          event_at?: string | null
          id?: string
          kind: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          detail?: string | null
          entity_id?: string | null
          event_at?: string | null
          id?: string
          kind?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_anamnesis: {
        Row: {
          allergies: string | null
          athlete_id: string
          created_at: string
          created_by: string | null
          food_preferences: string | null
          id: string
          intolerances: string | null
          medical_conditions: string | null
          medications: string | null
          notes: string | null
          recorded_at: string
          supplements: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allergies?: string | null
          athlete_id: string
          created_at?: string
          created_by?: string | null
          food_preferences?: string | null
          id?: string
          intolerances?: string | null
          medical_conditions?: string | null
          medications?: string | null
          notes?: string | null
          recorded_at?: string
          supplements?: string | null
          updated_at?: string
        }
        Update: {
          allergies?: string | null
          athlete_id?: string
          created_at?: string
          created_by?: string | null
          food_preferences?: string | null
          id?: string
          intolerances?: string | null
          medical_conditions?: string | null
          medications?: string | null
          notes?: string | null
          recorded_at?: string
          supplements?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_anamnesis_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      foods: {
        Row: {
          carbs_g: number
          category: string | null
          created_at: string
          created_by: string | null
          fat_g: number
          fiber_g: number | null
          id: string
          kcal: number
          micros: Json
          name: string
          portions: Json
          protein_g: number
          source: string
          source_ref: string | null
          swap_group: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carbs_g: number
          category?: string | null
          created_at?: string
          created_by?: string | null
          fat_g: number
          fiber_g?: number | null
          id?: string
          kcal: number
          micros?: Json
          name: string
          portions?: Json
          protein_g: number
          source?: string
          source_ref?: string | null
          swap_group?: string | null
          updated_at?: string
        }
        Update: {
          carbs_g?: number
          category?: string | null
          created_at?: string
          created_by?: string | null
          fat_g?: number
          fiber_g?: number | null
          id?: string
          kcal?: number
          micros?: Json
          name?: string
          portions?: Json
          protein_g?: number
          source?: string
          source_ref?: string | null
          swap_group?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      nutrition_days: {
        Row: {
          athlete_id: string
          carbs_g: number | null
          created_at: string
          created_by: string | null
          fat_g: number | null
          fiber_g: number | null
          id: string
          kcal_target: number | null
          kind: Database["public"]["Enums"]["nutrition_day_kind"]
          micro_targets: Json
          name: string
          plan_id: string
          position: number
          protein_g: number | null
          updated_at: string
          weekdays: number[]
          workout_block_id: string | null
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          carbs_g?: number | null
          created_at?: string
          created_by?: string | null
          fat_g?: number | null
          fiber_g?: number | null
          id?: string
          kcal_target?: number | null
          kind?: Database["public"]["Enums"]["nutrition_day_kind"]
          micro_targets?: Json
          name: string
          plan_id: string
          position?: number
          protein_g?: number | null
          updated_at?: string
          weekdays?: number[]
          workout_block_id?: string | null
        }
        Update: {
          athlete_id?: string
          carbs_g?: number | null
          created_at?: string
          created_by?: string | null
          fat_g?: number | null
          fiber_g?: number | null
          id?: string
          kcal_target?: number | null
          kind?: Database["public"]["Enums"]["nutrition_day_kind"]
          micro_targets?: Json
          name?: string
          plan_id?: string
          position?: number
          protein_g?: number | null
          updated_at?: string
          weekdays?: number[]
          workout_block_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_days_block_fk"
            columns: ["workout_block_id", "athlete_id"]
            isOneToOne: false
            referencedRelation: "workout_blocks"
            referencedColumns: ["id", "athlete_id"]
          },
          {
            foreignKeyName: "nutrition_days_plan_fk"
            columns: ["plan_id", "athlete_id"]
            isOneToOne: false
            referencedRelation: "nutrition_plans"
            referencedColumns: ["id", "athlete_id"]
          },
        ]
      }
      nutrition_meal_items: {
        Row: {
          alternative_to: string | null
          athlete_id: string
          category: string | null
          created_at: string
          created_by: string | null
          food_id: string | null
          free_swap: boolean
          grams: number
          id: string
          ingredients: Json | null
          meal_id: string
          name: string
          notes: string | null
          per_100: Json
          portion_label: string | null
          position: number
          recipe_id: string | null
          swap_basis: string | null
          swap_group: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alternative_to?: string | null
          athlete_id: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          food_id?: string | null
          free_swap?: boolean
          grams: number
          id?: string
          ingredients?: Json | null
          meal_id: string
          name: string
          notes?: string | null
          per_100: Json
          portion_label?: string | null
          position?: number
          recipe_id?: string | null
          swap_basis?: string | null
          swap_group?: string | null
          updated_at?: string
        }
        Update: {
          alternative_to?: string | null
          athlete_id?: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          food_id?: string | null
          free_swap?: boolean
          grams?: number
          id?: string
          ingredients?: Json | null
          meal_id?: string
          name?: string
          notes?: string | null
          per_100?: Json
          portion_label?: string | null
          position?: number
          recipe_id?: string | null
          swap_basis?: string | null
          swap_group?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_meal_items_alternative_fk"
            columns: ["alternative_to", "meal_id"]
            isOneToOne: false
            referencedRelation: "nutrition_meal_items"
            referencedColumns: ["id", "meal_id"]
          },
          {
            foreignKeyName: "nutrition_meal_items_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nutrition_meal_items_meal_fk"
            columns: ["meal_id", "athlete_id"]
            isOneToOne: false
            referencedRelation: "nutrition_meals"
            referencedColumns: ["id", "athlete_id"]
          },
          {
            foreignKeyName: "nutrition_meal_items_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_meals: {
        Row: {
          alternative_to: string | null
          athlete_id: string
          carbs_g: number | null
          created_at: string
          created_by: string | null
          day_id: string | null
          day_of_week: number | null
          description: string | null
          fat_g: number | null
          fiber_g: number | null
          id: string
          is_flexible: boolean
          kcal: number | null
          meal_type: Database["public"]["Enums"]["meal_type"]
          name: string
          notes: string | null
          plan_id: string
          position: number
          protein_g: number | null
          time_of_day: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alternative_to?: string | null
          athlete_id: string
          carbs_g?: number | null
          created_at?: string
          created_by?: string | null
          day_id?: string | null
          day_of_week?: number | null
          description?: string | null
          fat_g?: number | null
          fiber_g?: number | null
          id?: string
          is_flexible?: boolean
          kcal?: number | null
          meal_type?: Database["public"]["Enums"]["meal_type"]
          name: string
          notes?: string | null
          plan_id: string
          position?: number
          protein_g?: number | null
          time_of_day?: string | null
          updated_at?: string
        }
        Update: {
          alternative_to?: string | null
          athlete_id?: string
          carbs_g?: number | null
          created_at?: string
          created_by?: string | null
          day_id?: string | null
          day_of_week?: number | null
          description?: string | null
          fat_g?: number | null
          fiber_g?: number | null
          id?: string
          is_flexible?: boolean
          kcal?: number | null
          meal_type?: Database["public"]["Enums"]["meal_type"]
          name?: string
          notes?: string | null
          plan_id?: string
          position?: number
          protein_g?: number | null
          time_of_day?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_meals_alternative_fk"
            columns: ["alternative_to", "plan_id"]
            isOneToOne: false
            referencedRelation: "nutrition_meals"
            referencedColumns: ["id", "plan_id"]
          },
          {
            foreignKeyName: "nutrition_meals_day_fk"
            columns: ["day_id", "plan_id"]
            isOneToOne: false
            referencedRelation: "nutrition_days"
            referencedColumns: ["id", "plan_id"]
          },
          {
            foreignKeyName: "nutrition_meals_plan_fk"
            columns: ["plan_id", "athlete_id"]
            isOneToOne: false
            referencedRelation: "nutrition_plans"
            referencedColumns: ["id", "athlete_id"]
          },
        ]
      }
      nutrition_templates: {
        Row: {
          created_at: string
          created_by: string
          days: Json
          description: string | null
          id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          days?: Json
          description?: string | null
          id?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          days?: Json
          description?: string | null
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      professional_brands: {
        Row: {
          color: string | null
          logo_path: string | null
          name: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          logo_path?: string | null
          name?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          color?: string | null
          logo_path?: string | null
          name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "professional_brands_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          created_at: string
          created_by: string
          id: string
          ingredients: Json
          instructions: string | null
          prep_min: number | null
          servings: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          ingredients?: Json
          instructions?: string | null
          prep_min?: number | null
          servings?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          ingredients?: Json
          instructions?: string | null
          prep_min?: number | null
          servings?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      shopping_lists: {
        Row: {
          athlete_id: string
          checked: string[]
          created_at: string
          created_by: string | null
          from_day: string
          id: string
          to_day: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          checked?: string[]
          created_at?: string
          created_by?: string | null
          from_day: string
          id?: string
          to_day: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          checked?: string[]
          created_at?: string
          created_by?: string | null
          from_day?: string
          id?: string
          to_day?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_lists_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_notes: {
        Row: {
          athlete_id: string
          content: string
          created_at: string
          created_by: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_notes_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_plans: {
        Row: {
          athlete_id: string
          carbs_g: number | null
          created_at: string
          created_by: string | null
          description: string | null
          end_date: string | null
          fat_g: number | null
          id: string
          kcal_target: number | null
          owner: Database["public"]["Enums"]["plan_owner"]
          protein_g: number | null
          start_date: string | null
          status: Database["public"]["Enums"]["plan_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          carbs_g?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string | null
          fat_g?: number | null
          id?: string
          kcal_target?: number | null
          owner?: Database["public"]["Enums"]["plan_owner"]
          protein_g?: number | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["plan_status"]
          title: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          carbs_g?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string | null
          fat_g?: number | null
          id?: string
          kcal_target?: number | null
          owner?: Database["public"]["Enums"]["plan_owner"]
          protein_g?: number | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["plan_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_plans_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_accounts: {
        Row: {
          billing_interval: string
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          plan: string | null
          seats: number
          status: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          trial_ends_at: string
          updated_at: string
          user_id: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      studio_members: {
        Row: {
          created_at: string
          email: string
          id: string
          member_id: string | null
          owner_id: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      exercise_favorites: {
        Row: {
          created_at: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          name: string
          user_id?: string
        }
        Update: never
        Relationships: []
      }
      health_consents: {
        Row: {
          granted_at: string
          id: string
          user_id: string
          version: string
          withdrawn_at: string | null
        }
        Insert: {
          granted_at?: string
          id?: string
          user_id: string
          version: string
          withdrawn_at?: string | null
        }
        Update: {
          granted_at?: string
          id?: string
          user_id?: string
          version?: string
          withdrawn_at?: string | null
        }
        Relationships: []
      }
      pending_role_choices: {
        Row: {
          created_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      planned_workouts: {
        Row: {
          athlete_id: string
          block_id: string | null
          created_at: string
          created_by: string | null
          day: string
          id: string
          notes: string | null
          plan_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          block_id?: string | null
          created_at?: string
          created_by?: string | null
          day: string
          id?: string
          notes?: string | null
          plan_id: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          block_id?: string | null
          created_at?: string
          created_by?: string | null
          day?: string
          id?: string
          notes?: string | null
          plan_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "planned_workouts_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planned_workouts_block_fk"
            columns: ["block_id", "plan_id"]
            isOneToOne: false
            referencedRelation: "workout_blocks"
            referencedColumns: ["id", "plan_id"]
          },
          {
            foreignKeyName: "planned_workouts_plan_fk"
            columns: ["plan_id", "athlete_id"]
            isOneToOne: false
            referencedRelation: "workout_plans"
            referencedColumns: ["id", "athlete_id"]
          },
        ]
      }
      professional_profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          city: string | null
          created_at: string
          display_name: string
          headline: string | null
          id: string
          is_listed: boolean
          is_sponsored: boolean
          role_type: Database["public"]["Enums"]["app_role"]
          specialized_sports: string[]
          specialties: string[]
          sponsored_until: string | null
          sports: string[]
          updated_at: string
          user_id: string
          works_online: boolean
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          created_at?: string
          display_name: string
          headline?: string | null
          id?: string
          is_listed?: boolean
          is_sponsored?: boolean
          role_type: Database["public"]["Enums"]["app_role"]
          specialized_sports?: string[]
          specialties?: string[]
          sponsored_until?: string | null
          sports?: string[]
          updated_at?: string
          user_id: string
          works_online?: boolean
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          created_at?: string
          display_name?: string
          headline?: string | null
          id?: string
          is_listed?: boolean
          is_sponsored?: boolean
          role_type?: Database["public"]["Enums"]["app_role"]
          specialized_sports?: string[]
          specialties?: string[]
          sponsored_until?: string | null
          sports?: string[]
          updated_at?: string
          user_id?: string
          works_online?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "professional_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          birth_date: string | null
          created_at: string
          full_name: string | null
          height_cm: number | null
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          birth_date?: string | null
          created_at?: string
          full_name?: string | null
          height_cm?: number | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          birth_date?: string | null
          created_at?: string
          full_name?: string | null
          height_cm?: number | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      performance_tests: {
        Row: {
          athlete_id: string
          created_at: string
          created_by: string | null
          id: string
          test: string
          test_date: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          test: string
          test_date?: string
          updated_at?: string
          value: number
        }
        Update: {
          athlete_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          test?: string
          test_date?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "performance_tests_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sport_sessions: {
        Row: {
          athlete_id: string
          created_at: string
          created_by: string | null
          distance_m: number | null
          duration_min: number
          id: string
          is_match: boolean
          notes: string | null
          rpe: number
          session_date: string
          sport: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          created_by?: string | null
          distance_m?: number | null
          duration_min: number
          id?: string
          is_match?: boolean
          notes?: string | null
          rpe: number
          session_date?: string
          sport: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          created_at?: string
          created_by?: string | null
          distance_m?: number | null
          duration_min?: number
          id?: string
          is_match?: boolean
          notes?: string | null
          rpe?: number
          session_date?: string
          sport?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sport_sessions_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sport_sessions_sport_fkey"
            columns: ["sport"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      sports: {
        Row: {
          default_kind: Database["public"]["Enums"]["exercise_kind"]
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          default_kind?: Database["public"]["Enums"]["exercise_kind"]
          id: string
          name: string
        }
        Update: {
          default_kind?: Database["public"]["Enums"]["exercise_kind"]
          id?: string
          name?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          attempts: number
          created_at: string
          email: string
          id: string
          last_error: string | null
          message: string
          name: string
          next_attempt_at: string
          sent_at: string | null
          status: string
          subject: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          email: string
          id?: string
          last_error?: string | null
          message: string
          name: string
          next_attempt_at?: string
          sent_at?: string | null
          status?: string
          subject: string
        }
        Update: {
          attempts?: number
          created_at?: string
          email?: string
          id?: string
          last_error?: string | null
          message?: string
          name?: string
          next_attempt_at?: string
          sent_at?: string | null
          status?: string
          subject?: string
        }
        Relationships: []
      }
      athlete_access: {
        Row: {
          access: string
          athlete_id: string
          created_at: string
          professional_id: string
          type: Database["public"]["Enums"]["assignment_type"]
        }
        ComputedFields: never
        Insert: {
          access: string
          athlete_id: string
          created_at?: string
          professional_id?: string
          type: Database["public"]["Enums"]["assignment_type"]
        }
        Update: {
          access?: string
          athlete_id?: string
          created_at?: string
          professional_id?: string
          type?: Database["public"]["Enums"]["assignment_type"]
        }
        Relationships: [
          {
            foreignKeyName: "athlete_access_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_access_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      athlete_packages: {
        Row: {
          amount_cents: number
          created_at: string
          description: string | null
          id: string
          period_count: number
          period_unit: string
          professional_id: string
          renews: boolean
          title: string
          type: Database["public"]["Enums"]["assignment_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          description?: string | null
          id?: string
          period_count: number
          period_unit: string
          professional_id?: string
          renews: boolean
          title: string
          type: Database["public"]["Enums"]["assignment_type"]
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          description?: string | null
          id?: string
          period_count?: number
          period_unit?: string
          professional_id?: string
          renews?: boolean
          title?: string
          type?: Database["public"]["Enums"]["assignment_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "athlete_packages_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      athlete_purchases: {
        Row: {
          amount_cents: number
          athlete_id: string | null
          cancel_at_period_end: boolean
          created_at: string
          id: string
          package_id: string | null
          paid_at: string | null
          paid_until: string | null
          period_count: number
          period_unit: string
          professional_id: string | null
          renews: boolean
          status: string
          stripe_account_id: string
          stripe_customer_id: string | null
          stripe_session_id: string | null
          stripe_subscription_id: string | null
          title: string
          type: Database["public"]["Enums"]["assignment_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          athlete_id?: string | null
          cancel_at_period_end?: boolean
          created_at?: string
          id?: string
          package_id?: string | null
          paid_at?: string | null
          paid_until?: string | null
          period_count: number
          period_unit: string
          professional_id?: string | null
          renews: boolean
          status?: string
          stripe_account_id: string
          stripe_customer_id?: string | null
          stripe_session_id?: string | null
          stripe_subscription_id?: string | null
          title: string
          type: Database["public"]["Enums"]["assignment_type"]
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          athlete_id?: string | null
          cancel_at_period_end?: boolean
          created_at?: string
          id?: string
          package_id?: string | null
          paid_at?: string | null
          paid_until?: string | null
          period_count?: number
          period_unit?: string
          professional_id?: string | null
          renews?: boolean
          status?: string
          stripe_account_id?: string
          stripe_customer_id?: string | null
          stripe_session_id?: string | null
          stripe_subscription_id?: string | null
          title?: string
          type?: Database["public"]["Enums"]["assignment_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "athlete_purchases_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_purchases_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "athlete_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_purchases_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_accounts: {
        Row: {
          charges_enabled: boolean
          created_at: string
          details_submitted: boolean
          on_unpaid: string
          stripe_account_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          charges_enabled?: boolean
          created_at?: string
          details_submitted?: boolean
          on_unpaid?: string
          stripe_account_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          charges_enabled?: boolean
          created_at?: string
          details_submitted?: boolean
          on_unpaid?: string
          stripe_account_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      questionnaire_templates: {
        Row: {
          created_at: string
          created_by: string
          id: string
          intro: string | null
          questions: Json
          title: string
          type: Database["public"]["Enums"]["assignment_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          intro?: string | null
          questions: Json
          title: string
          type: Database["public"]["Enums"]["assignment_type"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          intro?: string | null
          questions?: Json
          title?: string
          type?: Database["public"]["Enums"]["assignment_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "questionnaire_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      questionnaires: {
        Row: {
          answers: Json
          athlete_id: string
          created_at: string
          id: string
          intro: string | null
          professional_id: string | null
          questions: Json
          submitted_at: string | null
          title: string
          type: Database["public"]["Enums"]["assignment_type"]
        }
        ComputedFields: never
        Insert: {
          answers?: Json
          athlete_id: string
          created_at?: string
          id?: string
          intro?: string | null
          professional_id?: string | null
          questions: Json
          submitted_at?: string | null
          title: string
          type: Database["public"]["Enums"]["assignment_type"]
        }
        Update: {
          answers?: Json
          athlete_id?: string
          created_at?: string
          id?: string
          intro?: string | null
          professional_id?: string | null
          questions?: Json
          submitted_at?: string | null
          title?: string
          type?: Database["public"]["Enums"]["assignment_type"]
        }
        Relationships: [
          {
            foreignKeyName: "questionnaires_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questionnaires_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      volume_settings: {
        Row: {
          muscles: Json
          secondary: number
          targets: Json
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          muscles?: Json
          secondary?: number
          targets?: Json
          updated_at?: string
          user_id?: string
        }
        Update: {
          muscles?: Json
          secondary?: number
          targets?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "volume_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wearable_connections: {
        Row: {
          aggregator: string | null
          athlete_id: string
          created_at: string
          created_by: string | null
          external_user_id: string | null
          id: string
          last_error: string | null
          last_synced_at: string | null
          provider: Database["public"]["Enums"]["wearable_provider"]
          scopes: string[]
          status: Database["public"]["Enums"]["wearable_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aggregator?: string | null
          athlete_id: string
          created_at?: string
          created_by?: string | null
          external_user_id?: string | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          provider: Database["public"]["Enums"]["wearable_provider"]
          scopes?: string[]
          status?: Database["public"]["Enums"]["wearable_status"]
          updated_at?: string
        }
        Update: {
          aggregator?: string | null
          athlete_id?: string
          created_at?: string
          created_by?: string | null
          external_user_id?: string | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          provider?: Database["public"]["Enums"]["wearable_provider"]
          scopes?: string[]
          status?: Database["public"]["Enums"]["wearable_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wearable_connections_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wearable_credentials: {
        Row: {
          connection_id: string
          created_at: string
          credentials: Json
          expires_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          created_at?: string
          credentials?: Json
          expires_at?: string | null
          updated_at?: string
        }
        Update: {
          connection_id?: string
          created_at?: string
          credentials?: Json
          expires_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wearable_credentials_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "wearable_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      wearable_sync_logs: {
        Row: {
          athlete_id: string
          connection_id: string
          created_at: string
          error_message: string | null
          finished_at: string | null
          id: string
          provider: Database["public"]["Enums"]["wearable_provider"]
          records_processed: number
          started_at: string
          status: Database["public"]["Enums"]["sync_status"]
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          connection_id: string
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          provider: Database["public"]["Enums"]["wearable_provider"]
          records_processed?: number
          started_at?: string
          status: Database["public"]["Enums"]["sync_status"]
        }
        Update: {
          athlete_id?: string
          connection_id?: string
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          provider?: Database["public"]["Enums"]["wearable_provider"]
          records_processed?: number
          started_at?: string
          status?: Database["public"]["Enums"]["sync_status"]
        }
        Relationships: [
          {
            foreignKeyName: "wearable_sync_logs_conn_fk"
            columns: ["connection_id", "athlete_id"]
            isOneToOne: false
            referencedRelation: "wearable_connections"
            referencedColumns: ["id", "athlete_id"]
          },
        ]
      }
      workout_blocks: {
        Row: {
          athlete_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          plan_id: string
          position: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          plan_id: string
          position?: number
          title: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          plan_id?: string
          position?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_blocks_plan_fk"
            columns: ["plan_id", "athlete_id"]
            isOneToOne: false
            referencedRelation: "workout_plans"
            referencedColumns: ["id", "athlete_id"]
          },
        ]
      }
      workout_exercises: {
        Row: {
          athlete_id: string
          block_id: string
          continues: boolean
          created_at: string
          created_by: string | null
          distance_m: number | null
          duration_s: number | null
          exercise_name: string
          id: string
          kind: Database["public"]["Enums"]["exercise_kind"]
          legacy_kind: string | null
          load_kg: number | null
          muscle: string | null
          notes: string | null
          pace_s_km: number | null
          position: number
          reps: string | null
          rest: string | null
          rest_seconds: number | null
          rpe: number | null
          secondary_muscles: string[] | null
          sets: number | null
          technique_note: string | null
          techniques: string[]
          tempo: string | null
          updated_at: string
          video_path: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          block_id: string
          continues?: boolean
          created_at?: string
          created_by?: string | null
          distance_m?: number | null
          duration_s?: number | null
          exercise_name: string
          id?: string
          kind?: Database["public"]["Enums"]["exercise_kind"]
          legacy_kind?: string | null
          load_kg?: number | null
          muscle?: string | null
          notes?: string | null
          pace_s_km?: number | null
          position?: number
          reps?: string | null
          rest?: string | null
          rest_seconds?: number | null
          rpe?: number | null
          secondary_muscles?: string[] | null
          sets?: number | null
          technique_note?: string | null
          techniques?: string[]
          tempo?: string | null
          updated_at?: string
          video_path?: string | null
          video_url?: string | null
        }
        Update: {
          athlete_id?: string
          block_id?: string
          continues?: boolean
          created_at?: string
          created_by?: string | null
          distance_m?: number | null
          duration_s?: number | null
          exercise_name?: string
          id?: string
          kind?: Database["public"]["Enums"]["exercise_kind"]
          legacy_kind?: string | null
          load_kg?: number | null
          muscle?: string | null
          notes?: string | null
          pace_s_km?: number | null
          position?: number
          reps?: string | null
          rest?: string | null
          rest_seconds?: number | null
          rpe?: number | null
          secondary_muscles?: string[] | null
          sets?: number | null
          technique_note?: string | null
          techniques?: string[]
          tempo?: string | null
          updated_at?: string
          video_path?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workout_exercises_block_fk"
            columns: ["block_id", "athlete_id"]
            isOneToOne: false
            referencedRelation: "workout_blocks"
            referencedColumns: ["id", "athlete_id"]
          },
        ]
      }
      workout_plans: {
        Row: {
          athlete_id: string
          created_at: string
          created_by: string | null
          description: string | null
          end_date: string | null
          id: string
          owner: Database["public"]["Enums"]["plan_owner"]
          sport: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["plan_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string | null
          id?: string
          owner?: Database["public"]["Enums"]["plan_owner"]
          sport?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["plan_status"]
          title: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string | null
          id?: string
          owner?: Database["public"]["Enums"]["plan_owner"]
          sport?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["plan_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_plans_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_plans_sport_fkey"
            columns: ["sport"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_set_logs: {
        Row: {
          athlete_id: string
          created_at: string
          created_by: string | null
          distance_m: number | null
          duration_s: number | null
          exercise_name: string
          id: string
          load_kg: number | null
          log_date: string
          reps: number | null
          set_number: number
          updated_at: string
          workout_exercise_id: string | null
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          created_by?: string | null
          distance_m?: number | null
          duration_s?: number | null
          exercise_name: string
          id?: string
          load_kg?: number | null
          log_date?: string
          reps?: number | null
          set_number: number
          updated_at?: string
          workout_exercise_id?: string | null
        }
        Update: {
          athlete_id?: string
          created_at?: string
          created_by?: string | null
          distance_m?: number | null
          duration_s?: number | null
          exercise_name?: string
          id?: string
          load_kg?: number | null
          log_date?: string
          reps?: number | null
          set_number?: number
          updated_at?: string
          workout_exercise_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workout_set_logs_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_set_logs_exercise_fk"
            columns: ["workout_exercise_id", "athlete_id"]
            isOneToOne: false
            referencedRelation: "workout_exercises"
            referencedColumns: ["id", "athlete_id"]
          },
        ]
      }
      workout_templates: {
        Row: {
          blocks: Json
          created_at: string
          created_by: string
          description: string | null
          id: string
          sport: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blocks?: Json
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          sport?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          blocks?: Json
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          sport?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_templates_sport_fkey"
            columns: ["sport"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      archive_former_plan: {
        Args: {
          p_plan_id: string
          p_type: Database["public"]["Enums"]["assignment_type"]
        }
        Returns: undefined
      }
      calendar_feed: { Args: { _token: string }; Returns: Json }
      calendar_token: { Args: { _rotate?: boolean }; Returns: string }
      cancel_appointment: {
        Args: {
          _id: string
        }
        Returns: undefined
      }
      claim_emails: {
        Args: {
          _limit?: number
        }
        Returns: {
          actor_name: string
          assignment_type: Database["public"]["Enums"]["assignment_type"]
          id: string
          kind: string
          recipient: string
          to_professional: boolean
        }[]
      }
      my_billing: { Args: never; Returns: Json }
      studio_add_member: { Args: { _email: string }; Returns: undefined }
      studio_accept: { Args: { _id: string }; Returns: undefined }
      studio_remove_member: { Args: { _id: string }; Returns: undefined }
      grant_health_consent: { Args: { _version: string }; Returns: undefined }
      unused_exercise_videos: { Args: never; Returns: string[] }
      withdraw_health_consent: { Args: never; Returns: undefined }
      my_athletes_without_consent: { Args: never; Returns: string[] }
      choose_initial_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: undefined
      }
      accepts_payments: { Args: { _pro: string }; Returns: boolean }
      my_athlete_payments: {
        Args: never
        Returns: {
          access: string
          athlete_id: string
          blocked: boolean
          linked: boolean
          name: string
          paid_until: string
          type: Database["public"]["Enums"]["assignment_type"]
        }[]
      }
      my_blockers: { Args: { _type: Database["public"]["Enums"]["assignment_type"] }; Returns: string[] }
      my_blocks: {
        Args: never
        Returns: {
          name: string
          professional_id: string
          type: Database["public"]["Enums"]["assignment_type"]
        }[]
      }
      submit_questionnaire: { Args: { _answers: Json; _id: string }; Returns: undefined }
      submit_contact_message: {
        Args: {
          _email: string
          _message: string
          _name: string
          _subject: string
          _website?: string
        }
        Returns: undefined
      }
      admin_account_summary: {
        Args: { _user_id: string }
        Returns: Json
      }
      admin_delete_account: {
        Args: { _user_id: string }
        Returns: undefined
      }
      delete_my_account: {
        Args: never
        Returns: undefined
      }
      export_my_data: {
        Args: never
        Returns: Json
      }
      finish_email: {
        Args: {
          _error?: string
          _id: string
          _retry?: boolean
        }
        Returns: undefined
      }
      get_activity: {
        Args: {
          p_all?: boolean
          p_before?: number
          p_category?: string
          p_limit?: number
        }
        Returns: {
          about_me: boolean
          action: string
          actor_name: string
          created_at: string
          detail: string
          id: number
          is_mine: boolean
          subject_name: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      i_have_a_coach: {
        Args: never
        Returns: boolean
      }
      invite_athlete: {
        Args: {
          _email: string
          _type: Database["public"]["Enums"]["assignment_type"]
        }
        Returns: undefined
      }
      is_active_professional_for: {
        Args: {
          _athlete_id: string
          _type?: Database["public"]["Enums"]["assignment_type"]
        }
        Returns: boolean
      }
      is_admin: {
        Args: never
        Returns: boolean
      }
      log_activity: {
        Args: {
          _action: string
          _by_admin?: boolean
          _detail?: string
          _entity: string
          _private?: boolean
          _subject: string
        }
        Returns: undefined
      }
      my_athlete_ids: {
        Args: {
          _type?: Database["public"]["Enums"]["assignment_type"]
        }
        Returns: string[]
      }
      my_professional_ids: {
        Args: never
        Returns: string[]
      }
      my_requester_ids: {
        Args: never
        Returns: string[]
      }
      notify_user: {
        Args: {
          _detail?: string
          _entity: string
          _event_at?: string
          _kind: string
          _user: string
        }
        Returns: undefined
      }
      queue_email: {
        Args: {
          _actor: string
          _assignment_id: string
          _invitation_id: string
          _kind: string
          _recipient_email: string
          _recipient_id: string
          _type: Database["public"]["Enums"]["assignment_type"]
        }
        Returns: undefined
      }
      report_error: {
        Args: {
          p_message: string
          p_path?: string
          p_source: string
          p_stack?: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      request_professional: {
        Args: {
          p_professional_id: string
          p_type: Database["public"]["Enums"]["assignment_type"]
        }
        Returns: string
      }
      save_nutrition_plan: {
        Args: {
          _athlete_id: string
          _plan: Json
        }
        Returns: string
      }
      save_workout_plan: {
        Args: {
          _athlete_id: string
          _plan: Json
        }
        Returns: string
      }
      schedule_workouts: {
        Args: {
          _athlete_id: string
          _from: string
          _items: Json
          _plan_id: string
          _to: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "coach"
        | "user"
        | "atleta"
        | "nutrizionista"
      assignment_initiator:
        | "professional"
        | "athlete"
      assignment_status:
        | "pending"
        | "active"
        | "paused"
        | "ended"
      assignment_type:
        | "coaching"
        | "nutrition"
      data_source:
        | "manual"
        | "garmin"
        | "apple_health"
        | "health_connect"
        | "strava"
        | "whoop"
        | "oura"
        | "other"
      exercise_kind: "load" | "time"
      meal_type:
        | "breakfast"
        | "snack_am"
        | "lunch"
        | "snack_pm"
        | "dinner"
        | "pre_workout"
        | "post_workout"
        | "other"
      nutrition_day_kind: "any" | "training" | "rest"
      plan_owner:
        | "professional"
        | "athlete"
      plan_status:
        | "draft"
        | "active"
        | "archived"
      sync_status:
        | "success"
        | "partial"
        | "error"
      wearable_provider:
        | "garmin"
        | "apple_health"
        | "health_connect"
        | "strava"
        | "whoop"
        | "oura"
      wearable_status:
        | "connected"
        | "disconnected"
        | "error"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: [
        "admin",
        "coach",
        "user",
        "atleta",
        "nutrizionista",
      ],
      assignment_initiator: [
        "professional",
        "athlete",
      ],
      assignment_status: [
        "pending",
        "active",
        "paused",
        "ended",
      ],
      assignment_type: [
        "coaching",
        "nutrition",
      ],
      data_source: [
        "manual",
        "garmin",
        "apple_health",
        "health_connect",
        "strava",
        "whoop",
        "oura",
        "other",
      ],
      exercise_kind: ["load", "time"],
      meal_type: [
        "breakfast",
        "snack_am",
        "lunch",
        "snack_pm",
        "dinner",
        "pre_workout",
        "post_workout",
        "other",
      ],
      nutrition_day_kind: ["any", "training", "rest"],
      plan_owner: [
        "professional",
        "athlete",
      ],
      plan_status: [
        "draft",
        "active",
        "archived",
      ],
      sync_status: [
        "success",
        "partial",
        "error",
      ],
      wearable_provider: [
        "garmin",
        "apple_health",
        "health_connect",
        "strava",
        "whoop",
        "oura",
      ],
      wearable_status: [
        "connected",
        "disconnected",
        "error",
      ],
    },
  },
} as const
