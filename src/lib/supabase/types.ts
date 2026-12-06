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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      access_logs: {
        Row: {
          client_id: string
          created_at: string
          id: number
          pro_id: string
          scope: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: never
          pro_id: string
          scope: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: never
          pro_id?: string
          scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_logs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "access_logs_pro_id_fkey"
            columns: ["pro_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activities: {
        Row: {
          created_at: string
          distance_m: number
          duration_seconds: number
          elevation_gain_m: number | null
          id: string
          legacy_id: string | null
          notes: string | null
          source: string
          sport: string
          started_at: string
          track: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distance_m?: number
          duration_seconds: number
          elevation_gain_m?: number | null
          id?: string
          legacy_id?: string | null
          notes?: string | null
          source?: string
          sport: string
          started_at: string
          track?: Json | null
          user_id: string
        }
        Update: {
          created_at?: string
          distance_m?: number
          duration_seconds?: number
          elevation_gain_m?: number | null
          id?: string
          legacy_id?: string | null
          notes?: string | null
          source?: string
          sport?: string
          started_at?: string
          track?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      body_measurements: {
        Row: {
          arm_cm: number | null
          body_fat_pct: number | null
          chest_cm: number | null
          created_at: string
          created_by: string
          hip_cm: number | null
          id: string
          legacy_id: string | null
          measured_on: string
          notes: string | null
          skinfolds: Json | null
          thigh_cm: number | null
          user_id: string
          waist_cm: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          arm_cm?: number | null
          body_fat_pct?: number | null
          chest_cm?: number | null
          created_at?: string
          created_by: string
          hip_cm?: number | null
          id?: string
          legacy_id?: string | null
          measured_on: string
          notes?: string | null
          skinfolds?: Json | null
          thigh_cm?: number | null
          user_id: string
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Update: {
          arm_cm?: number | null
          body_fat_pct?: number | null
          chest_cm?: number | null
          created_at?: string
          created_by?: string
          hip_cm?: number | null
          id?: string
          legacy_id?: string | null
          measured_on?: string
          notes?: string | null
          skinfolds?: Json | null
          thigh_cm?: number | null
          user_id?: string
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "body_measurements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "body_measurements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_links: {
        Row: {
          can_assign_nutrition: boolean
          can_assign_training: boolean
          client_id: string
          created_at: string
          id: string
          pro_id: string
          revoked_at: string | null
          revoked_by: string | null
          share_activity: boolean
          share_body: boolean
          share_nutrition: boolean
          share_training: boolean
          status: string
        }
        ComputedFields: never
        Insert: {
          can_assign_nutrition?: boolean
          can_assign_training?: boolean
          client_id: string
          created_at?: string
          id?: string
          pro_id: string
          revoked_at?: string | null
          revoked_by?: string | null
          share_activity?: boolean
          share_body?: boolean
          share_nutrition?: boolean
          share_training?: boolean
          status?: string
        }
        Update: {
          can_assign_nutrition?: boolean
          can_assign_training?: boolean
          client_id?: string
          created_at?: string
          id?: string
          pro_id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          share_activity?: boolean
          share_body?: boolean
          share_nutrition?: boolean
          share_training?: boolean
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_links_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_links_pro_id_fkey"
            columns: ["pro_id"]
            isOneToOne: false
            referencedRelation: "professional_profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "client_links_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          author_id: string
          body: string
          client_id: string
          created_at: string
          id: string
          pro_id: string | null
          target_id: string | null
          target_type: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          client_id: string
          created_at?: string
          id?: string
          pro_id?: string | null
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          author_id?: string
          body?: string
          client_id?: string
          created_at?: string
          id?: string
          pro_id?: string | null
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_pro_id_fkey"
            columns: ["pro_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      consent_events: {
        Row: {
          client_id: string
          created_at: string
          granted: boolean
          id: number
          link_id: string
          permission: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          granted: boolean
          id?: never
          link_id: string
          permission: string
        }
        Update: {
          client_id?: string
          created_at?: string
          granted?: boolean
          id?: never
          link_id?: string
          permission?: string
        }
        Relationships: [
          {
            foreignKeyName: "consent_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consent_events_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "client_links"
            referencedColumns: ["id"]
          },
        ]
      }
      deload_weeks: {
        Row: {
          created_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
          week_start: string
        }
        Update: {
          created_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "deload_weeks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          created_at: string
          id: string
          legacy_id: string | null
          muscle_group: string
          name: string
          owner_id: string | null
          slug: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          legacy_id?: string | null
          muscle_group: string
          name: string
          owner_id?: string | null
          slug?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          legacy_id?: string | null
          muscle_group?: string
          name?: string
          owner_id?: string | null
          slug?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      food_entries: {
        Row: {
          carbs: number
          created_at: string
          day: string
          fat: number
          food_id: string | null
          grams: number
          id: string
          kcal: number
          legacy_id: string | null
          meal: string
          name: string
          protein: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          carbs?: number
          created_at?: string
          day: string
          fat?: number
          food_id?: string | null
          grams?: number
          id?: string
          kcal?: number
          legacy_id?: string | null
          meal: string
          name: string
          protein?: number
          user_id: string
        }
        Update: {
          carbs?: number
          created_at?: string
          day?: string
          fat?: number
          food_id?: string | null
          grams?: number
          id?: string
          kcal?: number
          legacy_id?: string | null
          meal?: string
          name?: string
          protein?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_entries_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "food_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      foods: {
        Row: {
          barcode: string | null
          carbs: number
          category: string
          created_at: string
          fat: number
          id: string
          kcal: number
          legacy_id: string | null
          name: string
          owner_id: string | null
          portion_g: number | null
          protein: number
          source: string | null
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          carbs?: number
          category?: string
          created_at?: string
          fat?: number
          id?: string
          kcal: number
          legacy_id?: string | null
          name: string
          owner_id?: string | null
          portion_g?: number | null
          protein?: number
          source?: string | null
        }
        Update: {
          barcode?: string | null
          carbs?: number
          category?: string
          created_at?: string
          fat?: number
          id?: string
          kcal?: number
          legacy_id?: string | null
          name?: string
          owner_id?: string | null
          portion_g?: number | null
          protein?: number
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "foods_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_events: {
        Row: {
          achieved_at: string
          goal_id: string
          id: string
          period_key: string
          seen_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string
          goal_id: string
          id?: string
          period_key: string
          seen_at?: string | null
          user_id: string
        }
        Update: {
          achieved_at?: string
          goal_id?: string
          id?: string
          period_key?: string
          seen_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_events_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          achieved_at: string | null
          baseline: number | null
          block: string | null
          copied_from: string | null
          created_at: string
          deadline: string | null
          exercise_id: string | null
          exercise_name: string | null
          id: string
          kind: string
          measure: string | null
          method: string | null
          period: string
          scope: string | null
          sport: string | null
          steps_done: number
          target: number
          title: string | null
          updated_at: string
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          baseline?: number | null
          block?: never
          copied_from?: string | null
          created_at?: string
          deadline?: string | null
          exercise_id?: string | null
          exercise_name?: string | null
          id?: string
          kind: string
          measure?: string | null
          method?: string | null
          period?: string
          scope?: string | null
          sport?: string | null
          steps_done?: number
          target: number
          title?: string | null
          updated_at?: string
          user_id: string
          year: number
        }
        Update: {
          achieved_at?: string | null
          baseline?: number | null
          block?: never
          copied_from?: string | null
          created_at?: string
          deadline?: string | null
          exercise_id?: string | null
          exercise_name?: string | null
          id?: string
          kind?: string
          measure?: string | null
          method?: string | null
          period?: string
          scope?: string | null
          sport?: string | null
          steps_done?: number
          target?: number
          title?: string | null
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "goals_copied_from_fkey"
            columns: ["copied_from"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          id: string
          note: string | null
          pro_id: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          expires_at?: string
          id?: string
          note?: string | null
          pro_id: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          note?: string | null
          pro_id?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invitations_pro_id_fkey"
            columns: ["pro_id"]
            isOneToOne: false
            referencedRelation: "professional_profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "invitations_used_by_fkey"
            columns: ["used_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_marks: {
        Row: {
          day: string
          meal: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          meal: string
          status: string
          user_id: string
        }
        Update: {
          day?: string
          meal?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_marks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_plan_items: {
        Row: {
          carbs: number
          fat: number
          items: string[]
          kcal: number
          meal: string
          note: string | null
          options: NonNullable<Json>
          plan_id: string
          protein: number
          protein_min: number
        }
        ComputedFields: never
        Insert: {
          carbs: number
          fat: number
          items?: string[]
          kcal: number
          meal: string
          note?: string | null
          options?: NonNullable<Json>
          plan_id: string
          protein: number
          protein_min: number
        }
        Update: {
          carbs?: number
          fat?: number
          items?: string[]
          kcal?: number
          meal?: string
          note?: string | null
          options?: NonNullable<Json>
          plan_id?: string
          protein?: number
          protein_min?: number
        }
        Relationships: [
          {
            foreignKeyName: "meal_plan_items_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "meal_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_plans: {
        Row: {
          active: boolean
          client_id: string
          created_at: string
          created_by: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          client_id: string
          created_at?: string
          created_by: string
          id?: string
          name?: string
        }
        Update: {
          active?: boolean
          client_id?: string
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_plans_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_plans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_goals: {
        Row: {
          carbs: number
          fat: number
          goal_type: string
          kcal: number
          protein: number
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          carbs?: number
          fat?: number
          goal_type?: string
          kcal?: number
          protein?: number
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          carbs?: number
          fat?: number
          goal_type?: string
          kcal?: number
          protein?: number
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_goals_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nutrition_goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      prep_answers: {
        Row: {
          answered_at: string
          slot_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string
          slot_id: string
          status: string
          user_id: string
        }
        Update: {
          answered_at?: string
          slot_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prep_answers_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: true
            referencedRelation: "prep_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prep_answers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      prep_batches: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          ingredients: NonNullable<Json>
          name: string
          servings: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          ingredients?: NonNullable<Json>
          name: string
          servings: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          ingredients?: NonNullable<Json>
          name?: string
          servings?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prep_batches_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prep_batches_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      prep_slots: {
        Row: {
          batch_id: string | null
          created_at: string
          created_by: string | null
          day: string
          foods: NonNullable<Json>
          id: string
          meal: string
          name: string
          servings: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          day: string
          foods?: NonNullable<Json>
          id?: string
          meal: string
          name: string
          servings?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          day?: string
          foods?: NonNullable<Json>
          id?: string
          meal?: string
          name?: string
          servings?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prep_slots_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "prep_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prep_slots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prep_slots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_archived_measurements: {
        Row: {
          archived_at: string
          arm_cm: number | null
          body_fat_pct: number | null
          chest_cm: number | null
          former_client_name: string | null
          hip_cm: number | null
          id: string
          measured_on: string
          notes: string | null
          pro_id: string
          recorded_at: string
          skinfolds: Json | null
          thigh_cm: number | null
          waist_cm: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string
          arm_cm?: number | null
          body_fat_pct?: number | null
          chest_cm?: number | null
          former_client_name?: string | null
          hip_cm?: number | null
          id?: string
          measured_on: string
          notes?: string | null
          pro_id: string
          recorded_at: string
          skinfolds?: Json | null
          thigh_cm?: number | null
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Update: {
          archived_at?: string
          arm_cm?: number | null
          body_fat_pct?: number | null
          chest_cm?: number | null
          former_client_name?: string | null
          hip_cm?: number | null
          id?: string
          measured_on?: string
          notes?: string | null
          pro_id?: string
          recorded_at?: string
          skinfolds?: Json | null
          thigh_cm?: number | null
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_archived_measurements_pro_id_fkey"
            columns: ["pro_id"]
            isOneToOne: false
            referencedRelation: "professional_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      pro_notes: {
        Row: {
          archived_at: string | null
          body: string
          client_id: string | null
          created_at: string
          former_client_name: string | null
          id: string
          pro_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          body: string
          client_id?: string | null
          created_at?: string
          former_client_name?: string | null
          id?: string
          pro_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          body?: string
          client_id?: string | null
          created_at?: string
          former_client_name?: string | null
          id?: string
          pro_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_notes_pro_id_fkey"
            columns: ["pro_id"]
            isOneToOne: false
            referencedRelation: "professional_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      professional_profiles: {
        Row: {
          business_name: string | null
          created_at: string
          dpa_accepted_at: string
          dpa_version: string
          kind: string
          license_number: string | null
          qualification_declared_at: string | null
          qualifications: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          created_at?: string
          dpa_accepted_at: string
          dpa_version: string
          kind: string
          license_number?: string | null
          qualification_declared_at?: string | null
          qualifications?: string | null
          user_id: string
        }
        Update: {
          business_name?: string | null
          created_at?: string
          dpa_accepted_at?: string
          dpa_version?: string
          kind?: string
          license_number?: string | null
          qualification_declared_at?: string | null
          qualifications?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "professional_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          adult_confirmed_at: string | null
          birth_year: number | null
          created_at: string
          display_name: string
          id: string
          locale: string
          terms_accepted_at: string | null
          terms_version: string | null
        }
        ComputedFields: never
        Insert: {
          adult_confirmed_at?: string | null
          birth_year?: number | null
          created_at?: string
          display_name: string
          id: string
          locale?: string
          terms_accepted_at?: string | null
          terms_version?: string | null
        }
        Update: {
          adult_confirmed_at?: string | null
          birth_year?: number | null
          created_at?: string
          display_name?: string
          id?: string
          locale?: string
          terms_accepted_at?: string | null
          terms_version?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      routine_items: {
        Row: {
          alternative: string | null
          exercise_id: string
          id: string
          note: string | null
          position: number
          reps: string
          rest_seconds: number
          routine_id: string
          sets: number
          superset: string | null
        }
        ComputedFields: never
        Insert: {
          alternative?: string | null
          exercise_id: string
          id?: string
          note?: string | null
          position: number
          reps?: string
          rest_seconds?: number
          routine_id: string
          sets?: number
          superset?: string | null
        }
        Update: {
          alternative?: string | null
          exercise_id?: string
          id?: string
          note?: string | null
          position?: number
          reps?: string
          rest_seconds?: number
          routine_id?: string
          sets?: number
          superset?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "routine_items_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routine_items_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "routines"
            referencedColumns: ["id"]
          },
        ]
      }
      routines: {
        Row: {
          archived: boolean
          client_id: string | null
          created_at: string
          id: string
          is_template: boolean
          legacy_id: string | null
          name: string
          notes: string | null
          owner_id: string
          source_routine_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          client_id?: string | null
          created_at?: string
          id?: string
          is_template?: boolean
          legacy_id?: string | null
          name: string
          notes?: string | null
          owner_id: string
          source_routine_id?: string | null
          updated_at?: string
        }
        Update: {
          archived?: boolean
          client_id?: string | null
          created_at?: string
          id?: string
          is_template?: boolean
          legacy_id?: string | null
          name?: string
          notes?: string | null
          owner_id?: string
          source_routine_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "routines_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routines_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routines_source_routine_id_fkey"
            columns: ["source_routine_id"]
            isOneToOne: false
            referencedRelation: "routines"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          current_period_end: string | null
          pro_id: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          current_period_end?: string | null
          pro_id: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tier?: string
          updated_at?: string
        }
        Update: {
          current_period_end?: string | null
          pro_id?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tier?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_pro_id_fkey"
            columns: ["pro_id"]
            isOneToOne: true
            referencedRelation: "professional_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_settings: {
        Row: {
          adherence_target_pct: number
          bell: boolean
          checkin_measures: string
          checkin_weight: string
          free_meals_per_week: number
          goal_push: boolean
          rest_default_seconds: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          adherence_target_pct?: number
          bell?: boolean
          checkin_measures?: string
          checkin_weight?: string
          free_meals_per_week?: number
          goal_push?: boolean
          rest_default_seconds?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          adherence_target_pct?: number
          bell?: boolean
          checkin_measures?: string
          checkin_weight?: string
          free_meals_per_week?: number
          goal_push?: boolean
          rest_default_seconds?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sets: {
        Row: {
          ex_position: number
          exercise_id: string | null
          exercise_name: string
          id: string
          kg: number
          reps: number
          rpe: number | null
          set_index: number
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          ex_position: number
          exercise_id?: string | null
          exercise_name: string
          id?: string
          kg?: number
          reps?: number
          rpe?: number | null
          set_index: number
          workout_id: string
        }
        Update: {
          ex_position?: number
          exercise_id?: string | null
          exercise_name?: string
          id?: string
          kg?: number
          reps?: number
          rpe?: number | null
          set_index?: number
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_sets_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sets_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      workouts: {
        Row: {
          client_ref: string | null
          created_at: string
          duration_seconds: number
          id: string
          legacy_id: string | null
          name: string
          routine_id: string | null
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_ref?: string | null
          created_at?: string
          duration_seconds: number
          id?: string
          legacy_id?: string | null
          name: string
          routine_id?: string | null
          started_at: string
          user_id: string
        }
        Update: {
          client_ref?: string | null
          created_at?: string
          duration_seconds?: number
          id?: string
          legacy_id?: string | null
          name?: string
          routine_id?: string | null
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workouts_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "routines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: { Args: { p_code: string }; Returns: string }
      assign_routine_template: {
        Args: { p_clients: string[]; p_template: string }
        Returns: number
      }
      can_edit_plan: { Args: { p_plan: string }; Returns: boolean }
      can_edit_routine: { Args: { p_routine: string }; Returns: boolean }
      can_view_plan: { Args: { p_plan: string }; Returns: boolean }
      can_view_routine: { Args: { p_routine: string }; Returns: boolean }
      create_invitation: { Args: { p_note?: string }; Returns: string }
      import_v1_rows: {
        Args: { p_kind: string; p_rows: Json }
        Returns: number
      }
      is_linked: { Args: { p_other: string }; Returns: boolean }
      log_access: {
        Args: { p_client: string; p_scope: string }
        Returns: undefined
      }
      my_professionals: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_name: string
          can_assign_nutrition: boolean
          can_assign_training: boolean
          created_at: string
          display_name: string
          kind: string
          license_number: string
          link_id: string
          pro_id: string
          qualifications: string
          revoked_at: string
          share_activity: boolean
          share_body: boolean
          share_nutrition: boolean
          share_training: boolean
          status: string
        }[]
      }
      prep_slot_answered: { Args: { p_slot: string }; Returns: boolean }
      pro_can: { Args: { p_client: string; p_scope: string }; Returns: boolean }
      revoke_link: { Args: { p_link: string }; Returns: undefined }
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string }
        Returns: undefined
      }
      set_link_permissions: {
        Args: { p_link: string; p_perms: Json }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
