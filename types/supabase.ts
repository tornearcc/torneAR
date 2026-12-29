export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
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
      ambassador_exclusions: {
        Row: {
          note: string
          team_id: string
        }
        Insert: {
          note: string
          team_id: string
        }
        Update: {
          note?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ambassador_exclusions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassador_exclusions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      ambassador_rewards: {
        Row: {
          ambassador_profile_id: string
          amount: number
          counted_profile_ids: string[]
          created_at: string
          id: string
          kind: string
          match_id: string
          note: string | null
          paid_at: string | null
          paid_by: string | null
          status: string
          team_id: string
        }
        Insert: {
          ambassador_profile_id: string
          amount: number
          counted_profile_ids?: string[]
          created_at?: string
          id?: string
          kind: string
          match_id: string
          note?: string | null
          paid_at?: string | null
          paid_by?: string | null
          status?: string
          team_id: string
        }
        Update: {
          ambassador_profile_id?: string
          amount?: number
          counted_profile_ids?: string[]
          created_at?: string
          id?: string
          kind?: string
          match_id?: string
          note?: string | null
          paid_at?: string | null
          paid_by?: string | null
          status?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ambassador_rewards_ambassador_profile_id_fkey"
            columns: ["ambassador_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassador_rewards_ambassador_profile_id_fkey"
            columns: ["ambassador_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassador_rewards_ambassador_profile_id_fkey"
            columns: ["ambassador_profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "ambassador_rewards_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassador_rewards_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassador_rewards_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassador_rewards_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "ambassador_rewards_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassador_rewards_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      ambassadors: {
        Row: {
          accepted_at: string
          created_at: string
          follow_missing_at: string | null
          follow_verified_at: string | null
          follow_verified_by: string | null
          instagram: string
          own_team_first_match_id: string | null
          own_team_id: string | null
          own_team_set_at: string | null
          payout_alias: string | null
          profile_id: string
          reactivated_at: string | null
          show_in_ranking: boolean
          status: string
          status_note: string | null
          terms_version: number
        }
        Insert: {
          accepted_at?: string
          created_at?: string
          follow_missing_at?: string | null
          follow_verified_at?: string | null
          follow_verified_by?: string | null
          instagram: string
          own_team_first_match_id?: string | null
          own_team_id?: string | null
          own_team_set_at?: string | null
          payout_alias?: string | null
          profile_id: string
          reactivated_at?: string | null
          show_in_ranking?: boolean
          status?: string
          status_note?: string | null
          terms_version: number
        }
        Update: {
          accepted_at?: string
          created_at?: string
          follow_missing_at?: string | null
          follow_verified_at?: string | null
          follow_verified_by?: string | null
          instagram?: string
          own_team_first_match_id?: string | null
          own_team_id?: string | null
          own_team_set_at?: string | null
          payout_alias?: string | null
          profile_id?: string
          reactivated_at?: string | null
          show_in_ranking?: boolean
          status?: string
          status_note?: string | null
          terms_version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ambassadors_follow_verified_by_fkey"
            columns: ["follow_verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassadors_follow_verified_by_fkey"
            columns: ["follow_verified_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassadors_follow_verified_by_fkey"
            columns: ["follow_verified_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "ambassadors_own_team_first_match_id_fkey"
            columns: ["own_team_first_match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassadors_own_team_id_fkey"
            columns: ["own_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassadors_own_team_id_fkey"
            columns: ["own_team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassadors_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassadors_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ambassadors_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      app_feedback: {
        Row: {
          created_at: string
          id: string
          message: string
          profile_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          message: string
          profile_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_feedback_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_feedback_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_feedback_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      app_logs: {
        Row: {
          created_at: string
          details: Json | null
          id: string
          level: string
          message: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          details?: Json | null
          id?: string
          level: string
          message: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          details?: Json | null
          id?: string
          level?: string
          message?: string
          user_id?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: number
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: number
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      app_versions: {
        Row: {
          latest_version: string
          min_required_version: string
          platform: string
          update_url: string
          updated_at: string
        }
        Insert: {
          latest_version: string
          min_required_version: string
          platform: string
          update_url: string
          updated_at?: string
        }
        Update: {
          latest_version?: string
          min_required_version?: string
          platform?: string
          update_url?: string
          updated_at?: string
        }
        Relationships: []
      }
      apple_credentials: {
        Row: {
          auth_user_id: string
          created_at: string
          refresh_token: string
          updated_at: string
        }
        Insert: {
          auth_user_id: string
          created_at?: string
          refresh_token: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string
          created_at?: string
          refresh_token?: string
          updated_at?: string
        }
        Relationships: []
      }
      badges: {
        Row: {
          criteria_description: string | null
          description: string | null
          entity_type: string
          icon_url: string | null
          id: string
          name: string
          slug: string
        }
        Insert: {
          criteria_description?: string | null
          description?: string | null
          entity_type?: string
          icon_url?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          criteria_description?: string | null
          description?: string | null
          entity_type?: string
          icon_url?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      banned_words: {
        Row: {
          created_at: string
          match_condensed: boolean
          note: string | null
          word: string
        }
        Insert: {
          created_at?: string
          match_condensed?: boolean
          note?: string | null
          word: string
        }
        Update: {
          created_at?: string
          match_condensed?: boolean
          note?: string | null
          word?: string
        }
        Relationships: []
      }
      cancellation_requests: {
        Row: {
          created_at: string
          id: string
          is_late: boolean
          match_id: string
          notes: string | null
          reason: string
          requested_by_team_id: string
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_late?: boolean
          match_id: string
          notes?: string | null
          reason: string
          requested_by_team_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_late?: boolean
          match_id?: string
          notes?: string | null
          reason?: string
          requested_by_team_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "cancellation_requests_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cancellation_requests_requested_by_team_id_fkey"
            columns: ["requested_by_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cancellation_requests_requested_by_team_id_fkey"
            columns: ["requested_by_team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          created_at: string
          created_by: string
          from_team_id: string
          id: string
          match_type: Database["public"]["Enums"]["match_type"] | null
          reminder_sent_at: string | null
          status: Database["public"]["Enums"]["challenge_status"]
          to_team_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          from_team_id: string
          id?: string
          match_type?: Database["public"]["Enums"]["match_type"] | null
          reminder_sent_at?: string | null
          status?: Database["public"]["Enums"]["challenge_status"]
          to_team_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          from_team_id?: string
          id?: string
          match_type?: Database["public"]["Enums"]["match_type"] | null
          reminder_sent_at?: string | null
          status?: Database["public"]["Enums"]["challenge_status"]
          to_team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenges_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "challenges_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_to_team_id_fkey"
            columns: ["to_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_to_team_id_fkey"
            columns: ["to_team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      content_reports: {
        Row: {
          content_snapshot: string | null
          created_at: string
          id: string
          reason: string
          reported_avatar_path: string | null
          reported_entity_id: string
          reported_entity_type: Database["public"]["Enums"]["report_entity_type"]
          reported_profile_id: string | null
          reporter_id: string
          status: Database["public"]["Enums"]["report_status"]
        }
        Insert: {
          content_snapshot?: string | null
          created_at?: string
          id?: string
          reason: string
          reported_avatar_path?: string | null
          reported_entity_id: string
          reported_entity_type: Database["public"]["Enums"]["report_entity_type"]
          reported_profile_id?: string | null
          reporter_id: string
          status?: Database["public"]["Enums"]["report_status"]
        }
        Update: {
          content_snapshot?: string | null
          created_at?: string
          id?: string
          reason?: string
          reported_avatar_path?: string | null
          reported_entity_id?: string
          reported_entity_type?: Database["public"]["Enums"]["report_entity_type"]
          reported_profile_id?: string | null
          reporter_id?: string
          status?: Database["public"]["Enums"]["report_status"]
        }
        Relationships: [
          {
            foreignKeyName: "content_reports_reported_profile_id_fkey"
            columns: ["reported_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_reports_reported_profile_id_fkey"
            columns: ["reported_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_reports_reported_profile_id_fkey"
            columns: ["reported_profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "content_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      conversation_reads: {
        Row: {
          conversation_id: string
          last_read_at: string
          profile_id: string
        }
        Insert: {
          conversation_id: string
          last_read_at?: string
          profile_id: string
        }
        Update: {
          conversation_id?: string
          last_read_at?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_reads_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_reads_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_reads_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_reads_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          match_id: string | null
          player_id: string | null
          team_id: string | null
          type: Database["public"]["Enums"]["conversation_type"]
        }
        Insert: {
          created_at?: string
          id?: string
          match_id?: string | null
          player_id?: string | null
          team_id?: string | null
          type: Database["public"]["Enums"]["conversation_type"]
        }
        Update: {
          created_at?: string
          id?: string
          match_id?: string | null
          player_id?: string | null
          team_id?: string | null
          type?: Database["public"]["Enums"]["conversation_type"]
        }
        Relationships: [
          {
            foreignKeyName: "conversations_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "conversations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      elo_history: {
        Row: {
          created_at: string
          delta: number
          elo_after: number
          elo_before: number
          id: string
          match_id: string
          season_id: string
          team_id: string
        }
        Insert: {
          created_at?: string
          delta: number
          elo_after: number
          elo_before: number
          id?: string
          match_id: string
          season_id: string
          team_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          elo_after?: number
          elo_before?: number
          id?: string
          match_id?: string
          season_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "elo_history_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elo_history_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elo_history_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elo_history_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_access: {
        Row: {
          feature: string
          granted_at: string
          granted_by: string | null
          profile_id: string
        }
        Insert: {
          feature: string
          granted_at?: string
          granted_by?: string | null
          profile_id: string
        }
        Update: {
          feature?: string
          granted_at?: string
          granted_by?: string | null
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_access_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feature_access_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feature_access_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "feature_access_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feature_access_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feature_access_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      format_rules: {
        Row: {
          format: Database["public"]["Enums"]["team_format"]
          max_squad_size: number
          min_players_to_start: number
          mixed_min_per_gender: number
          players_on_field: number
          updated_at: string
        }
        Insert: {
          format: Database["public"]["Enums"]["team_format"]
          max_squad_size: number
          min_players_to_start: number
          mixed_min_per_gender?: number
          players_on_field: number
          updated_at?: string
        }
        Update: {
          format?: Database["public"]["Enums"]["team_format"]
          max_squad_size?: number
          min_players_to_start?: number
          mixed_min_per_gender?: number
          players_on_field?: number
          updated_at?: string
        }
        Relationships: []
      }
      join_request_nudges: {
        Row: {
          profile_id: string
          request_id: string
          sent_at: string
          stage: number
        }
        Insert: {
          profile_id: string
          request_id: string
          sent_at?: string
          stage: number
        }
        Update: {
          profile_id?: string
          request_id?: string
          sent_at?: string
          stage?: number
        }
        Relationships: [
          {
            foreignKeyName: "join_request_nudges_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "team_join_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      link_clicks: {
        Row: {
          channel: string
          created_at: string
          id: number
          platform: string
        }
        Insert: {
          channel: string
          created_at?: string
          id?: never
          platform: string
        }
        Update: {
          channel?: string
          created_at?: string
          id?: never
          platform?: string
        }
        Relationships: []
      }
      market_player_post_applications: {
        Row: {
          applicant_profile_id: string
          created_at: string
          id: string
          post_id: string
          status: string
          team_id: string
          updated_at: string
        }
        Insert: {
          applicant_profile_id: string
          created_at?: string
          id?: string
          post_id: string
          status?: string
          team_id: string
          updated_at?: string
        }
        Update: {
          applicant_profile_id?: string
          created_at?: string
          id?: string
          post_id?: string
          status?: string
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_player_post_applications_applicant_profile_id_fkey"
            columns: ["applicant_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_player_post_applications_applicant_profile_id_fkey"
            columns: ["applicant_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_player_post_applications_applicant_profile_id_fkey"
            columns: ["applicant_profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "market_player_post_applications_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "market_player_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_player_post_applications_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_player_post_applications_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      market_player_posts: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          position: Database["public"]["Enums"]["player_position"]
          post_type: Database["public"]["Enums"]["market_post_type"]
          profile_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          position?: Database["public"]["Enums"]["player_position"]
          post_type: Database["public"]["Enums"]["market_post_type"]
          profile_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          position?: Database["public"]["Enums"]["player_position"]
          post_type?: Database["public"]["Enums"]["market_post_type"]
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_player_posts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_player_posts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_player_posts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      market_team_post_applications: {
        Row: {
          created_at: string
          id: string
          post_id: string
          profile_id: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          profile_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          profile_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_team_post_applications_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "market_team_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_team_post_applications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_team_post_applications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_team_post_applications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      market_team_posts: {
        Row: {
          auto_hidden_at: string | null
          complex: string | null
          created_at: string
          created_by: string
          description: string | null
          id: string
          is_active: boolean
          match_date: string | null
          match_time: string | null
          pitch_type: string | null
          position_wanted: Database["public"]["Enums"]["player_position"]
          team_id: string
          updated_at: string
          venue_id: string | null
          zone: string | null
        }
        Insert: {
          auto_hidden_at?: string | null
          complex?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          is_active?: boolean
          match_date?: string | null
          match_time?: string | null
          pitch_type?: string | null
          position_wanted?: Database["public"]["Enums"]["player_position"]
          team_id: string
          updated_at?: string
          venue_id?: string | null
          zone?: string | null
        }
        Update: {
          auto_hidden_at?: string | null
          complex?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          is_active?: boolean
          match_date?: string | null
          match_time?: string | null
          pitch_type?: string | null
          position_wanted?: Database["public"]["Enums"]["player_position"]
          team_id?: string
          updated_at?: string
          venue_id?: string | null
          zone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "market_team_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_team_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_team_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "market_team_posts_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_team_posts_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_team_posts_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "v_venues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_team_posts_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      match_coordination_nudges: {
        Row: {
          match_id: string
          profile_id: string
          ref_id: string
          sent_at: string
          stage: string
        }
        Insert: {
          match_id: string
          profile_id: string
          ref_id: string
          sent_at?: string
          stage: string
        }
        Update: {
          match_id?: string
          profile_id?: string
          ref_id?: string
          sent_at?: string
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_coordination_nudges_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_dispute_votes: {
        Row: {
          created_at: string
          id: string
          match_id: string
          profile_id: string
          voted_team_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          match_id: string
          profile_id: string
          voted_team_id: string
        }
        Update: {
          created_at?: string
          id?: string
          match_id?: string
          profile_id?: string
          voted_team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_dispute_votes_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_dispute_votes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_dispute_votes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_dispute_votes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "match_dispute_votes_voted_team_id_fkey"
            columns: ["voted_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_dispute_votes_voted_team_id_fkey"
            columns: ["voted_team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      match_goals: {
        Row: {
          created_at: string
          goals_count: number
          id: string
          match_id: string
          player_id: string
          team_id: string
        }
        Insert: {
          created_at?: string
          goals_count: number
          id?: string
          match_id: string
          player_id: string
          team_id: string
        }
        Update: {
          created_at?: string
          goals_count?: number
          id?: string
          match_id?: string
          player_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_goals_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_goals_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_goals_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_goals_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "match_goals_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_goals_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      match_participants: {
        Row: {
          checkin_at: string | null
          did_checkin: boolean
          id: string
          is_guest: boolean
          is_result_loader: boolean
          lineup_role: Database["public"]["Enums"]["lineup_role"]
          match_id: string
          profile_id: string
          team_id: string
        }
        Insert: {
          checkin_at?: string | null
          did_checkin?: boolean
          id?: string
          is_guest?: boolean
          is_result_loader?: boolean
          lineup_role?: Database["public"]["Enums"]["lineup_role"]
          match_id: string
          profile_id: string
          team_id: string
        }
        Update: {
          checkin_at?: string | null
          did_checkin?: boolean
          id?: string
          is_guest?: boolean
          is_result_loader?: boolean
          lineup_role?: Database["public"]["Enums"]["lineup_role"]
          match_id?: string
          profile_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_participants_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participants_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participants_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participants_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "match_participants_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participants_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      match_proposals: {
        Row: {
          created_at: string
          duration_minutes: number
          format: Database["public"]["Enums"]["team_format"]
          from_team_id: string
          id: string
          location: string | null
          location_lat: number | null
          location_lng: number | null
          match_id: string
          match_type: Database["public"]["Enums"]["match_type"]
          proposed_by: string
          scheduled_at: string
          signal_amount: number | null
          status: Database["public"]["Enums"]["proposal_status"]
          total_cost: number | null
          venue_id: string | null
        }
        Insert: {
          created_at?: string
          duration_minutes: number
          format: Database["public"]["Enums"]["team_format"]
          from_team_id: string
          id?: string
          location?: string | null
          location_lat?: number | null
          location_lng?: number | null
          match_id: string
          match_type: Database["public"]["Enums"]["match_type"]
          proposed_by: string
          scheduled_at: string
          signal_amount?: number | null
          status?: Database["public"]["Enums"]["proposal_status"]
          total_cost?: number | null
          venue_id?: string | null
        }
        Update: {
          created_at?: string
          duration_minutes?: number
          format?: Database["public"]["Enums"]["team_format"]
          from_team_id?: string
          id?: string
          location?: string | null
          location_lat?: number | null
          location_lng?: number | null
          match_id?: string
          match_type?: Database["public"]["Enums"]["match_type"]
          proposed_by?: string
          scheduled_at?: string
          signal_amount?: number | null
          status?: Database["public"]["Enums"]["proposal_status"]
          total_cost?: number | null
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "match_proposals_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_proposals_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_proposals_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_proposals_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_proposals_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_proposals_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "match_proposals_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "v_venues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_proposals_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      match_results: {
        Row: {
          goals_against: number
          goals_scored: number
          id: string
          match_id: string
          mvp_id: string | null
          scorers: Json
          status: Database["public"]["Enums"]["result_status"]
          submitted_at: string
          submitted_by: string
          team_id: string
        }
        Insert: {
          goals_against: number
          goals_scored: number
          id?: string
          match_id: string
          mvp_id?: string | null
          scorers?: Json
          status?: Database["public"]["Enums"]["result_status"]
          submitted_at?: string
          submitted_by: string
          team_id: string
        }
        Update: {
          goals_against?: number
          goals_scored?: number
          id?: string
          match_id?: string
          mvp_id?: string | null
          scorers?: Json
          status?: Database["public"]["Enums"]["result_status"]
          submitted_at?: string
          submitted_by?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_results_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_results_mvp_id_fkey"
            columns: ["mvp_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_results_mvp_id_fkey"
            columns: ["mvp_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_results_mvp_id_fkey"
            columns: ["mvp_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "match_results_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_results_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_results_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "match_results_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_results_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          challenge_id: string | null
          checkin_team_a_at: string | null
          checkin_team_b_at: string | null
          created_at: string
          disputed_at: string | null
          division_id: string | null
          duration_minutes: number | null
          finished_at: string | null
          format: Database["public"]["Enums"]["team_format"] | null
          id: string
          live_goals_a: number | null
          live_goals_b: number | null
          location: string | null
          location_lat: number | null
          location_lng: number | null
          match_type: Database["public"]["Enums"]["match_type"]
          penalties_a: number | null
          penalties_b: number | null
          reminder_24h_sent_at: string | null
          round_id: string | null
          scheduled_at: string | null
          season_id: string | null
          signal_amount: number | null
          started_at: string | null
          status: Database["public"]["Enums"]["match_status"]
          team_a_id: string
          team_b_id: string
          total_cost: number | null
          tournament_id: string | null
          unique_code: string | null
          updated_at: string
          venue_id: string | null
        }
        Insert: {
          challenge_id?: string | null
          checkin_team_a_at?: string | null
          checkin_team_b_at?: string | null
          created_at?: string
          disputed_at?: string | null
          division_id?: string | null
          duration_minutes?: number | null
          finished_at?: string | null
          format?: Database["public"]["Enums"]["team_format"] | null
          id?: string
          live_goals_a?: number | null
          live_goals_b?: number | null
          location?: string | null
          location_lat?: number | null
          location_lng?: number | null
          match_type?: Database["public"]["Enums"]["match_type"]
          penalties_a?: number | null
          penalties_b?: number | null
          reminder_24h_sent_at?: string | null
          round_id?: string | null
          scheduled_at?: string | null
          season_id?: string | null
          signal_amount?: number | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["match_status"]
          team_a_id: string
          team_b_id: string
          total_cost?: number | null
          tournament_id?: string | null
          unique_code?: string | null
          updated_at?: string
          venue_id?: string | null
        }
        Update: {
          challenge_id?: string | null
          checkin_team_a_at?: string | null
          checkin_team_b_at?: string | null
          created_at?: string
          disputed_at?: string | null
          division_id?: string | null
          duration_minutes?: number | null
          finished_at?: string | null
          format?: Database["public"]["Enums"]["team_format"] | null
          id?: string
          live_goals_a?: number | null
          live_goals_b?: number | null
          location?: string | null
          location_lat?: number | null
          location_lng?: number | null
          match_type?: Database["public"]["Enums"]["match_type"]
          penalties_a?: number | null
          penalties_b?: number | null
          reminder_24h_sent_at?: string | null
          round_id?: string | null
          scheduled_at?: string | null
          season_id?: string | null
          signal_amount?: number | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["match_status"]
          team_a_id?: string
          team_b_id?: string
          total_cost?: number | null
          tournament_id?: string | null
          unique_code?: string | null
          updated_at?: string
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "tournament_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_team_a_id_fkey"
            columns: ["team_a_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_team_a_id_fkey"
            columns: ["team_a_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_team_b_id_fkey"
            columns: ["team_b_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_team_b_id_fkey"
            columns: ["team_b_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "v_venues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          is_read: boolean
          message_type: string
          sender_profile_id: string
          sender_team_id: string | null
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          is_read?: boolean
          message_type?: string
          sender_profile_id: string
          sender_team_id?: string | null
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          is_read?: boolean
          message_type?: string
          sender_profile_id?: string
          sender_team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "messages_sender_team_id_fkey"
            columns: ["sender_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_team_id_fkey"
            columns: ["sender_team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          data: Json
          id: string
          is_read: boolean
          profile_id: string
          pushed_at: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        Insert: {
          body?: string | null
          created_at?: string
          data?: Json
          id?: string
          is_read?: boolean
          profile_id: string
          pushed_at?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        Update: {
          body?: string | null
          created_at?: string
          data?: Json
          id?: string
          is_read?: boolean
          profile_id?: string
          pushed_at?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Relationships: [
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      profile_attributions: {
        Row: {
          created_at: string
          profile_id: string
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
        }
        Insert: {
          created_at?: string
          profile_id: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Update: {
          created_at?: string
          profile_id?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profile_attributions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_attributions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_attributions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      profile_badges: {
        Row: {
          badge_id: string
          earned_at: string
          id: string
          profile_id: string
        }
        Insert: {
          badge_id: string
          earned_at?: string
          id?: string
          profile_id: string
        }
        Update: {
          badge_id?: string
          earned_at?: string
          id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_badges_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_badges_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_badges_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      profile_nudges: {
        Row: {
          profile_id: string
          sent_at: string
          stage: number
        }
        Insert: {
          profile_id: string
          sent_at?: string
          stage: number
        }
        Update: {
          profile_id?: string
          sent_at?: string
          stage?: number
        }
        Relationships: [
          {
            foreignKeyName: "profile_nudges_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_nudges_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_nudges_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      profiles: {
        Row: {
          auth_user_id: string
          avatar_url: string | null
          created_at: string
          date_of_birth: string | null
          expo_push_token: string | null
          favorite_team: string | null
          full_name: string
          gender: string | null
          id: string
          is_admin: boolean
          preferred_position: Database["public"]["Enums"]["player_position"]
          referred_by: string | null
          strong_foot: string | null
          updated_at: string
          username: string
          zone: string | null
        }
        Insert: {
          auth_user_id: string
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          expo_push_token?: string | null
          favorite_team?: string | null
          full_name: string
          gender?: string | null
          id?: string
          is_admin?: boolean
          preferred_position?: Database["public"]["Enums"]["player_position"]
          referred_by?: string | null
          strong_foot?: string | null
          updated_at?: string
          username: string
          zone?: string | null
        }
        Update: {
          auth_user_id?: string
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          expo_push_token?: string | null
          favorite_team?: string | null
          full_name?: string
          gender?: string | null
          id?: string
          is_admin?: boolean
          preferred_position?: Database["public"]["Enums"]["player_position"]
          referred_by?: string | null
          strong_foot?: string | null
          updated_at?: string
          username?: string
          zone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      result_dispute_votes: {
        Row: {
          created_at: string
          id: string
          match_id: string
          voted_for_team: string
          voter_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          match_id: string
          voted_for_team: string
          voter_id: string
        }
        Update: {
          created_at?: string
          id?: string
          match_id?: string
          voted_for_team?: string
          voter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "result_dispute_votes_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "result_dispute_votes_voted_for_team_fkey"
            columns: ["voted_for_team"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "result_dispute_votes_voted_for_team_fkey"
            columns: ["voted_for_team"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "result_dispute_votes_voter_id_fkey"
            columns: ["voter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "result_dispute_votes_voter_id_fkey"
            columns: ["voter_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "result_dispute_votes_voter_id_fkey"
            columns: ["voter_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      review_prompts: {
        Row: {
          app_version: string
          id: string
          platform: string
          profile_id: string
          requested_at: string
          trigger_name: string
        }
        Insert: {
          app_version: string
          id?: string
          platform: string
          profile_id: string
          requested_at?: string
          trigger_name: string
        }
        Update: {
          app_version?: string
          id?: string
          platform?: string
          profile_id?: string
          requested_at?: string
          trigger_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_prompts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_prompts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_prompts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      rival_post_alerts: {
        Row: {
          recipient_team_id: string
          sent_at: string
          source_team_id: string
        }
        Insert: {
          recipient_team_id: string
          sent_at?: string
          source_team_id: string
        }
        Update: {
          recipient_team_id?: string
          sent_at?: string
          source_team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rival_post_alerts_recipient_team_id_fkey"
            columns: ["recipient_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rival_post_alerts_recipient_team_id_fkey"
            columns: ["recipient_team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rival_post_alerts_source_team_id_fkey"
            columns: ["source_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rival_post_alerts_source_team_id_fkey"
            columns: ["source_team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      rival_posts: {
        Row: {
          alerted_count: number
          closed_at: string | null
          created_by: string
          days: number[]
          expires_at: string
          format: Database["public"]["Enums"]["team_format"]
          match_date: string | null
          match_time: string | null
          match_type_pref: string
          note: string | null
          published_at: string
          team_id: string
          time_slots: string[]
          venue_id: string | null
          zone: string
        }
        Insert: {
          alerted_count?: number
          closed_at?: string | null
          created_by: string
          days?: number[]
          expires_at: string
          format: Database["public"]["Enums"]["team_format"]
          match_date?: string | null
          match_time?: string | null
          match_type_pref?: string
          note?: string | null
          published_at?: string
          team_id: string
          time_slots?: string[]
          venue_id?: string | null
          zone: string
        }
        Update: {
          alerted_count?: number
          closed_at?: string | null
          created_by?: string
          days?: number[]
          expires_at?: string
          format?: Database["public"]["Enums"]["team_format"]
          match_date?: string | null
          match_time?: string | null
          match_type_pref?: string
          note?: string | null
          published_at?: string
          team_id?: string
          time_slots?: string[]
          venue_id?: string | null
          zone?: string
        }
        Relationships: [
          {
            foreignKeyName: "rival_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rival_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rival_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rival_posts_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rival_posts_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rival_posts_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "v_venues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rival_posts_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      season_standings: {
        Row: {
          best_format: Database["public"]["Enums"]["team_format"] | null
          captured_at: string
          category: Database["public"]["Enums"]["team_category"]
          draws: number
          elo_rating: number
          fair_play_score: number
          goals_against: number
          goals_for: number
          in_ranking: boolean
          is_active: boolean
          losses: number
          points: number
          preferred_format: Database["public"]["Enums"]["team_format"]
          rank_category: number | null
          rank_zone: number | null
          season_id: string
          shield_url: string | null
          team_id: string
          team_name: string
          wins: number
          zone: string
          zone_id: string | null
        }
        Insert: {
          best_format?: Database["public"]["Enums"]["team_format"] | null
          captured_at?: string
          category: Database["public"]["Enums"]["team_category"]
          draws: number
          elo_rating: number
          fair_play_score: number
          goals_against: number
          goals_for: number
          in_ranking: boolean
          is_active: boolean
          losses: number
          points: number
          preferred_format: Database["public"]["Enums"]["team_format"]
          rank_category?: number | null
          rank_zone?: number | null
          season_id: string
          shield_url?: string | null
          team_id: string
          team_name: string
          wins: number
          zone: string
          zone_id?: string | null
        }
        Update: {
          best_format?: Database["public"]["Enums"]["team_format"] | null
          captured_at?: string
          category?: Database["public"]["Enums"]["team_category"]
          draws?: number
          elo_rating?: number
          fair_play_score?: number
          goals_against?: number
          goals_for?: number
          in_ranking?: boolean
          is_active?: boolean
          losses?: number
          points?: number
          preferred_format?: Database["public"]["Enums"]["team_format"]
          rank_category?: number | null
          rank_zone?: number | null
          season_id?: string
          shield_url?: string | null
          team_id?: string
          team_name?: string
          wins?: number
          zone?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "season_standings_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      season_standings_formats: {
        Row: {
          draws: number
          elo_score: number
          format: Database["public"]["Enums"]["team_format"]
          losses: number
          points: number
          rank_category: number | null
          rank_zone: number | null
          season_id: string
          team_id: string
          wins: number
        }
        Insert: {
          draws: number
          elo_score: number
          format: Database["public"]["Enums"]["team_format"]
          losses: number
          points: number
          rank_category?: number | null
          rank_zone?: number | null
          season_id: string
          team_id: string
          wins: number
        }
        Update: {
          draws?: number
          elo_score?: number
          format?: Database["public"]["Enums"]["team_format"]
          losses?: number
          points?: number
          rank_category?: number | null
          rank_zone?: number | null
          season_id?: string
          team_id?: string
          wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "season_standings_formats_season_id_team_id_fkey"
            columns: ["season_id", "team_id"]
            isOneToOne: false
            referencedRelation: "season_standings"
            referencedColumns: ["season_id", "team_id"]
          },
        ]
      }
      seasons: {
        Row: {
          created_at: string
          ends_at: string
          id: string
          is_active: boolean
          name: string
          slug: string
          starts_at: string
        }
        Insert: {
          created_at?: string
          ends_at: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
          starts_at: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          starts_at?: string
        }
        Relationships: []
      }
      social_accounts: {
        Row: {
          access_token_secret_id: string | null
          created_at: string
          display_name: string
          external_id: string | null
          handle: string
          id: string
          is_active: boolean
          last_sync_error: string | null
          last_synced_at: string | null
          platform: string
          token_expires_at: string | null
        }
        Insert: {
          access_token_secret_id?: string | null
          created_at?: string
          display_name: string
          external_id?: string | null
          handle: string
          id?: string
          is_active?: boolean
          last_sync_error?: string | null
          last_synced_at?: string | null
          platform: string
          token_expires_at?: string | null
        }
        Update: {
          access_token_secret_id?: string | null
          created_at?: string
          display_name?: string
          external_id?: string | null
          handle?: string
          id?: string
          is_active?: boolean
          last_sync_error?: string | null
          last_synced_at?: string | null
          platform?: string
          token_expires_at?: string | null
        }
        Relationships: []
      }
      social_insights_daily: {
        Row: {
          account_id: string
          accounts_engaged: number | null
          comments: number | null
          day: string
          likes: number | null
          profile_views: number | null
          reach: number | null
          saves: number | null
          shares: number | null
          total_interactions: number | null
          updated_at: string
          views: number | null
          website_clicks: number | null
        }
        Insert: {
          account_id: string
          accounts_engaged?: number | null
          comments?: number | null
          day: string
          likes?: number | null
          profile_views?: number | null
          reach?: number | null
          saves?: number | null
          shares?: number | null
          total_interactions?: number | null
          updated_at?: string
          views?: number | null
          website_clicks?: number | null
        }
        Update: {
          account_id?: string
          accounts_engaged?: number | null
          comments?: number | null
          day?: string
          likes?: number | null
          profile_views?: number | null
          reach?: number | null
          saves?: number | null
          shares?: number | null
          total_interactions?: number | null
          updated_at?: string
          views?: number | null
          website_clicks?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "social_insights_daily_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_media_snapshots: {
        Row: {
          account_id: string
          avg_watch_ms: number | null
          caption: string | null
          captured_at: string
          comments: number | null
          likes: number | null
          media_id: string
          media_type: string | null
          permalink: string | null
          posted_at: string | null
          reach: number | null
          saved: number | null
          shares: number | null
          total_interactions: number | null
          views: number | null
        }
        Insert: {
          account_id: string
          avg_watch_ms?: number | null
          caption?: string | null
          captured_at: string
          comments?: number | null
          likes?: number | null
          media_id: string
          media_type?: string | null
          permalink?: string | null
          posted_at?: string | null
          reach?: number | null
          saved?: number | null
          shares?: number | null
          total_interactions?: number | null
          views?: number | null
        }
        Update: {
          account_id?: string
          avg_watch_ms?: number | null
          caption?: string | null
          captured_at?: string
          comments?: number | null
          likes?: number | null
          media_id?: string
          media_type?: string | null
          permalink?: string | null
          posted_at?: string | null
          reach?: number | null
          saved?: number | null
          shares?: number | null
          total_interactions?: number | null
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "social_media_snapshots_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_metrics_daily: {
        Row: {
          account_id: string
          captured_at: string
          created_at: string
          engagements: number | null
          followers: number | null
          following: number | null
          id: string
          posts_count: number | null
          profile_views: number | null
          raw: Json | null
          reach: number | null
          source: string
          views: number | null
        }
        Insert: {
          account_id: string
          captured_at: string
          created_at?: string
          engagements?: number | null
          followers?: number | null
          following?: number | null
          id?: string
          posts_count?: number | null
          profile_views?: number | null
          raw?: Json | null
          reach?: number | null
          source?: string
          views?: number | null
        }
        Update: {
          account_id?: string
          captured_at?: string
          created_at?: string
          engagements?: number | null
          followers?: number | null
          following?: number | null
          id?: string
          posts_count?: number | null
          profile_views?: number | null
          raw?: Json | null
          reach?: number | null
          source?: string
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "social_metrics_daily_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      team_claim_codes: {
        Row: {
          code: string
          created_at: string
          team_id: string
        }
        Insert: {
          code: string
          created_at?: string
          team_id: string
        }
        Update: {
          code?: string
          created_at?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_claim_codes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_claim_codes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      team_join_requests: {
        Row: {
          created_at: string
          id: string
          profile_id: string
          status: Database["public"]["Enums"]["join_request_status"]
          team_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          profile_id: string
          status?: Database["public"]["Enums"]["join_request_status"]
          team_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          profile_id?: string
          status?: Database["public"]["Enums"]["join_request_status"]
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_join_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_join_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_join_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "team_join_requests_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_join_requests_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          id: string
          joined_at: string
          profile_id: string
          role: Database["public"]["Enums"]["team_role"]
          team_id: string
        }
        Insert: {
          id?: string
          joined_at?: string
          profile_id: string
          role?: Database["public"]["Enums"]["team_role"]
          team_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          profile_id?: string
          role?: Database["public"]["Enums"]["team_role"]
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      team_nudges: {
        Row: {
          note: string | null
          profile_id: string | null
          sent_at: string
          stage: number
          team_id: string
        }
        Insert: {
          note?: string | null
          profile_id?: string | null
          sent_at?: string
          stage: number
          team_id: string
        }
        Update: {
          note?: string | null
          profile_id?: string | null
          sent_at?: string
          stage?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_nudges_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_nudges_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_nudges_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "team_nudges_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_nudges_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      team_rankings: {
        Row: {
          created_at: string
          draws: number
          elo_score: number
          format: Database["public"]["Enums"]["team_format"]
          losses: number
          matches_played: number
          team_id: string
          updated_at: string
          wins: number
        }
        Insert: {
          created_at?: string
          draws?: number
          elo_score?: number
          format: Database["public"]["Enums"]["team_format"]
          losses?: number
          matches_played?: number
          team_id: string
          updated_at?: string
          wins?: number
        }
        Update: {
          created_at?: string
          draws?: number
          elo_score?: number
          format?: Database["public"]["Enums"]["team_format"]
          losses?: number
          matches_played?: number
          team_id?: string
          updated_at?: string
          wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "team_rankings_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_rankings_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      team_stints: {
        Row: {
          created_at: string
          ended_at: string | null
          id: string
          is_reconstructed: boolean
          last_role: Database["public"]["Enums"]["team_role"] | null
          leave_reason: Database["public"]["Enums"]["stint_leave_reason"] | null
          profile_id: string
          shield_url: string | null
          started_at: string
          stats: Json | null
          stats_computed_at: string | null
          team_id: string
          team_name: string
        }
        Insert: {
          created_at?: string
          ended_at?: string | null
          id?: string
          is_reconstructed?: boolean
          last_role?: Database["public"]["Enums"]["team_role"] | null
          leave_reason?:
            | Database["public"]["Enums"]["stint_leave_reason"]
            | null
          profile_id: string
          shield_url?: string | null
          started_at: string
          stats?: Json | null
          stats_computed_at?: string | null
          team_id: string
          team_name: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          id?: string
          is_reconstructed?: boolean
          last_role?: Database["public"]["Enums"]["team_role"] | null
          leave_reason?:
            | Database["public"]["Enums"]["stint_leave_reason"]
            | null
          profile_id?: string
          shield_url?: string | null
          started_at?: string
          stats?: Json | null
          stats_computed_at?: string | null
          team_id?: string
          team_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_stints_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_stints_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_stints_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      team_zone_changes: {
        Row: {
          changed_by: string | null
          created_at: string
          from_zone: string
          id: string
          is_admin_override: boolean
          reason: string | null
          season_id: string | null
          team_id: string
          to_zone: string
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_zone: string
          id?: string
          is_admin_override?: boolean
          reason?: string | null
          season_id?: string | null
          team_id: string
          to_zone: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_zone?: string
          id?: string
          is_admin_override?: boolean
          reason?: string | null
          season_id?: string | null
          team_id?: string
          to_zone?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_zone_changes_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_zone_changes_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_zone_changes_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "team_zone_changes_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_zone_changes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_zone_changes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          ambassador_profile_id: string | null
          category: Database["public"]["Enums"]["team_category"]
          claim_code: string | null
          created_at: string
          elo_rating: number
          fair_play_score: number
          id: string
          in_ranking: boolean
          invite_code: string
          is_active: boolean
          matches_played: number
          name: string
          preferred_format: Database["public"]["Enums"]["team_format"]
          season_draws: number
          season_goals_against: number
          season_goals_for: number
          season_losses: number
          season_wins: number
          shield_url: string | null
          tournament_only: boolean
          updated_at: string
          zone: string
        }
        Insert: {
          ambassador_profile_id?: string | null
          category: Database["public"]["Enums"]["team_category"]
          claim_code?: string | null
          created_at?: string
          elo_rating?: number
          fair_play_score?: number
          id?: string
          in_ranking?: boolean
          invite_code?: string
          is_active?: boolean
          matches_played?: number
          name: string
          preferred_format: Database["public"]["Enums"]["team_format"]
          season_draws?: number
          season_goals_against?: number
          season_goals_for?: number
          season_losses?: number
          season_wins?: number
          shield_url?: string | null
          tournament_only?: boolean
          updated_at?: string
          zone: string
        }
        Update: {
          ambassador_profile_id?: string | null
          category?: Database["public"]["Enums"]["team_category"]
          claim_code?: string | null
          created_at?: string
          elo_rating?: number
          fair_play_score?: number
          id?: string
          in_ranking?: boolean
          invite_code?: string
          is_active?: boolean
          matches_played?: number
          name?: string
          preferred_format?: Database["public"]["Enums"]["team_format"]
          season_draws?: number
          season_goals_against?: number
          season_goals_for?: number
          season_losses?: number
          season_wins?: number
          shield_url?: string | null
          tournament_only?: boolean
          updated_at?: string
          zone?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_ambassador_profile_id_fkey"
            columns: ["ambassador_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_ambassador_profile_id_fkey"
            columns: ["ambassador_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_ambassador_profile_id_fkey"
            columns: ["ambassador_profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      tournament_bracket_slots: {
        Row: {
          bracket: string
          created_at: string
          id: string
          is_third_place: boolean
          label_a: string | null
          label_b: string | null
          match_id: string | null
          round_number: number
          slot: number
          stage_id: string
          team_a_id: string | null
          team_b_id: string | null
        }
        Insert: {
          bracket?: string
          created_at?: string
          id?: string
          is_third_place?: boolean
          label_a?: string | null
          label_b?: string | null
          match_id?: string | null
          round_number: number
          slot: number
          stage_id: string
          team_a_id?: string | null
          team_b_id?: string | null
        }
        Update: {
          bracket?: string
          created_at?: string
          id?: string
          is_third_place?: boolean
          label_a?: string | null
          label_b?: string | null
          match_id?: string | null
          round_number?: number
          slot?: number
          stage_id?: string
          team_a_id?: string | null
          team_b_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_bracket_slots_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_bracket_slots_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "tournament_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_bracket_slots_team_a_id_fkey"
            columns: ["team_a_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_bracket_slots_team_a_id_fkey"
            columns: ["team_a_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_bracket_slots_team_b_id_fkey"
            columns: ["team_b_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_bracket_slots_team_b_id_fkey"
            columns: ["team_b_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_checkins: {
        Row: {
          created_at: string
          distance_m: number | null
          lat: number | null
          lng: number | null
          match_id: string
          profile_id: string | null
          team_id: string
        }
        Insert: {
          created_at?: string
          distance_m?: number | null
          lat?: number | null
          lng?: number | null
          match_id: string
          profile_id?: string | null
          team_id: string
        }
        Update: {
          created_at?: string
          distance_m?: number | null
          lat?: number | null
          lng?: number | null
          match_id?: string
          profile_id?: string | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_checkins_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_checkins_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_checkins_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_checkins_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_checkins_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_checkins_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_divisions: {
        Row: {
          category: Database["public"]["Enums"]["team_category"]
          checkin_required: boolean
          counts_for_ranking: boolean
          created_at: string
          double_yellow_suspension: number
          format: Database["public"]["Enums"]["team_format"]
          id: string
          max_roster: number | null
          min_roster: number | null
          name: string
          points_draw: number
          points_loss: number
          points_win: number
          position: number
          red_suspension: number
          result_mode: string
          roster_open: boolean
          tiebreakers: string[]
          tournament_id: string
          yellow_limit: number | null
        }
        Insert: {
          category: Database["public"]["Enums"]["team_category"]
          checkin_required?: boolean
          counts_for_ranking?: boolean
          created_at?: string
          double_yellow_suspension?: number
          format: Database["public"]["Enums"]["team_format"]
          id?: string
          max_roster?: number | null
          min_roster?: number | null
          name: string
          points_draw?: number
          points_loss?: number
          points_win?: number
          position?: number
          red_suspension?: number
          result_mode?: string
          roster_open?: boolean
          tiebreakers?: string[]
          tournament_id: string
          yellow_limit?: number | null
        }
        Update: {
          category?: Database["public"]["Enums"]["team_category"]
          checkin_required?: boolean
          counts_for_ranking?: boolean
          created_at?: string
          double_yellow_suspension?: number
          format?: Database["public"]["Enums"]["team_format"]
          id?: string
          max_roster?: number | null
          min_roster?: number | null
          name?: string
          points_draw?: number
          points_loss?: number
          points_win?: number
          position?: number
          red_suspension?: number
          result_mode?: string
          roster_open?: boolean
          tiebreakers?: string[]
          tournament_id?: string
          yellow_limit?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_divisions_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_entries: {
        Row: {
          created_at: string
          division_id: string
          group_label: string | null
          id: string
          replaced_by: string | null
          requested_by: string | null
          seed: number | null
          status: Database["public"]["Enums"]["tournament_entry_status"]
          team_id: string
          updated_at: string
          withdraw_reason: string | null
        }
        Insert: {
          created_at?: string
          division_id: string
          group_label?: string | null
          id?: string
          replaced_by?: string | null
          requested_by?: string | null
          seed?: number | null
          status: Database["public"]["Enums"]["tournament_entry_status"]
          team_id: string
          updated_at?: string
          withdraw_reason?: string | null
        }
        Update: {
          created_at?: string
          division_id?: string
          group_label?: string | null
          id?: string
          replaced_by?: string | null
          requested_by?: string | null
          seed?: number | null
          status?: Database["public"]["Enums"]["tournament_entry_status"]
          team_id?: string
          updated_at?: string
          withdraw_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_entries_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "tournament_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_entries_replaced_by_fkey"
            columns: ["replaced_by"]
            isOneToOne: false
            referencedRelation: "tournament_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_entries_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_entries_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_entries_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_entries_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_entries_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_follows: {
        Row: {
          created_at: string
          profile_id: string
          tournament_id: string
        }
        Insert: {
          created_at?: string
          profile_id: string
          tournament_id: string
        }
        Update: {
          created_at?: string
          profile_id?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_follows_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_follows_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_follows_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_follows_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_match_events: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: Database["public"]["Enums"]["tournament_event_kind"]
          match_id: string
          player_id: string
          quantity: number
          team_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind: Database["public"]["Enums"]["tournament_event_kind"]
          match_id: string
          player_id: string
          quantity?: number
          team_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["tournament_event_kind"]
          match_id?: string
          player_id?: string
          quantity?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_match_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_match_events_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "tournament_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_match_ledger: {
        Row: {
          draws: number
          format: Database["public"]["Enums"]["team_format"]
          format_delta: number
          global_delta: number
          goals_against: number
          goals_for: number
          losses: number
          match_id: string
          played: number
          team_id: string
          wins: number
        }
        Insert: {
          draws?: number
          format: Database["public"]["Enums"]["team_format"]
          format_delta?: number
          global_delta?: number
          goals_against?: number
          goals_for?: number
          losses?: number
          match_id: string
          played?: number
          team_id: string
          wins?: number
        }
        Update: {
          draws?: number
          format?: Database["public"]["Enums"]["team_format"]
          format_delta?: number
          global_delta?: number
          goals_against?: number
          goals_for?: number
          losses?: number
          match_id?: string
          played?: number
          team_id?: string
          wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "tournament_match_ledger_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_ledger_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_ledger_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_notices: {
        Row: {
          created_at: string
          kind: string
          ref: string
          tournament_id: string
        }
        Insert: {
          created_at?: string
          kind: string
          ref?: string
          tournament_id: string
        }
        Update: {
          created_at?: string
          kind?: string
          ref?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_notices_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_organizers: {
        Row: {
          enabled_at: string
          enabled_by: string | null
          profile_id: string
          revoked_at: string | null
        }
        Insert: {
          enabled_at?: string
          enabled_by?: string | null
          profile_id: string
          revoked_at?: string | null
        }
        Update: {
          enabled_at?: string
          enabled_by?: string | null
          profile_id?: string
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_organizers_enabled_by_fkey"
            columns: ["enabled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_organizers_enabled_by_fkey"
            columns: ["enabled_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_organizers_enabled_by_fkey"
            columns: ["enabled_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_organizers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_organizers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_organizers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      tournament_player_claims: {
        Row: {
          created_at: string
          id: string
          player_id: string
          profile_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          player_id: string
          profile_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          player_id?: string
          profile_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_player_claims_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "tournament_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_claims_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_claims_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_claims_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_player_claims_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_claims_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_claims_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      tournament_player_documents: {
        Row: {
          document: string
          player_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          document: string
          player_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          document?: string
          player_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_player_documents_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "tournament_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_documents_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_documents_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_documents_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      tournament_players: {
        Row: {
          created_at: string
          display_name: string
          entry_id: string
          id: string
          left_at: string | null
          profile_id: string | null
          shirt_number: number | null
        }
        Insert: {
          created_at?: string
          display_name: string
          entry_id: string
          id?: string
          left_at?: string | null
          profile_id?: string | null
          shirt_number?: number | null
        }
        Update: {
          created_at?: string
          display_name?: string
          entry_id?: string
          id?: string
          left_at?: string | null
          profile_id?: string | null
          shirt_number?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_players_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "tournament_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_players_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_players_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_players_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      tournament_result_log: {
        Row: {
          action: string
          actor: string | null
          created_at: string
          id: string
          match_id: string
          payload: Json
        }
        Insert: {
          action: string
          actor?: string | null
          created_at?: string
          id?: string
          match_id: string
          payload?: Json
        }
        Update: {
          action?: string
          actor?: string | null
          created_at?: string
          id?: string
          match_id?: string
          payload?: Json
        }
        Relationships: [
          {
            foreignKeyName: "tournament_result_log_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_result_log_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_result_log_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_result_log_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_result_proposals: {
        Row: {
          created_at: string
          events: Json
          goals_a: number
          goals_b: number
          match_id: string
          penalties_a: number | null
          penalties_b: number | null
          submitted_by: string | null
          team_id: string
          wo: string | null
        }
        Insert: {
          created_at?: string
          events?: Json
          goals_a: number
          goals_b: number
          match_id: string
          penalties_a?: number | null
          penalties_b?: number | null
          submitted_by?: string | null
          team_id: string
          wo?: string | null
        }
        Update: {
          created_at?: string
          events?: Json
          goals_a?: number
          goals_b?: number
          match_id?: string
          penalties_a?: number | null
          penalties_b?: number | null
          submitted_by?: string | null
          team_id?: string
          wo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_result_proposals_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_result_proposals_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_result_proposals_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_result_proposals_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_result_proposals_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_result_proposals_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_rounds: {
        Row: {
          created_at: string
          group_label: string | null
          id: string
          name: string
          number: number
          stage_id: string
        }
        Insert: {
          created_at?: string
          group_label?: string | null
          id?: string
          name: string
          number: number
          stage_id: string
        }
        Update: {
          created_at?: string
          group_label?: string | null
          id?: string
          name?: string
          number?: number
          stage_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_rounds_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "tournament_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_sanction_overrides: {
        Row: {
          created_at: string
          created_by: string | null
          division_id: string
          matches: number
          player_id: string
          reason: string
          source_match_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          division_id: string
          matches: number
          player_id: string
          reason: string
          source_match_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          division_id?: string
          matches?: number
          player_id?: string
          reason?: string
          source_match_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_sanction_overrides_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_sanction_overrides_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_sanction_overrides_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_sanction_overrides_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "tournament_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_sanction_overrides_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "tournament_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_sanction_overrides_source_match_id_fkey"
            columns: ["source_match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_sanctions: {
        Row: {
          created_at: string
          created_by: string | null
          division_id: string
          id: string
          kind: string
          matches: number | null
          player_id: string | null
          points: number | null
          reason: string | null
          source: string
          source_match_id: string | null
          starts_at: string
          team_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          division_id: string
          id?: string
          kind: string
          matches?: number | null
          player_id?: string | null
          points?: number | null
          reason?: string | null
          source?: string
          source_match_id?: string | null
          starts_at?: string
          team_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          division_id?: string
          id?: string
          kind?: string
          matches?: number | null
          player_id?: string | null
          points?: number | null
          reason?: string | null
          source?: string
          source_match_id?: string | null
          starts_at?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_sanctions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_sanctions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_sanctions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_sanctions_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "tournament_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_sanctions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "tournament_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_sanctions_source_match_id_fkey"
            columns: ["source_match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_sanctions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_sanctions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_staff: {
        Row: {
          created_at: string
          profile_id: string
          role: Database["public"]["Enums"]["tournament_staff_role"]
          tournament_id: string
        }
        Insert: {
          created_at?: string
          profile_id: string
          role: Database["public"]["Enums"]["tournament_staff_role"]
          tournament_id: string
        }
        Update: {
          created_at?: string
          profile_id?: string
          role?: Database["public"]["Enums"]["tournament_staff_role"]
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_staff_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_staff_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_staff_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_staff_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_stages: {
        Row: {
          config: Json
          division_id: string
          group_count: number
          id: string
          kind: Database["public"]["Enums"]["tournament_stage_kind"]
          legs: number
          name: string
          position: number
          qualify_per_group: number | null
          seeded_from: Json | null
        }
        Insert: {
          config?: Json
          division_id: string
          group_count?: number
          id?: string
          kind: Database["public"]["Enums"]["tournament_stage_kind"]
          legs?: number
          name: string
          position: number
          qualify_per_group?: number | null
          seeded_from?: Json | null
        }
        Update: {
          config?: Json
          division_id?: string
          group_count?: number
          id?: string
          kind?: Database["public"]["Enums"]["tournament_stage_kind"]
          legs?: number
          name?: string
          position?: number
          qualify_per_group?: number | null
          seeded_from?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_stages_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "tournament_divisions"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_tiebreaks: {
        Row: {
          created_at: string
          created_by: string | null
          division_id: string
          id: string
          team_ids: string[]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          division_id: string
          id?: string
          team_ids: string[]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          division_id?: string
          id?: string
          team_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "tournament_tiebreaks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_tiebreaks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_tiebreaks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tournament_tiebreaks_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "tournament_divisions"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments: {
        Row: {
          accent_color: string | null
          contact: string | null
          created_at: string
          description: string | null
          documents_enabled: boolean
          id: string
          instagram: string | null
          is_demo: boolean
          join_code: string
          name: string
          owner_id: string
          prizes: string | null
          rules_text: string | null
          shield_url: string | null
          slug: string
          sponsors: Json
          status: Database["public"]["Enums"]["tournament_status"]
          updated_at: string
          venue_ids: string[]
          zone: string
        }
        Insert: {
          accent_color?: string | null
          contact?: string | null
          created_at?: string
          description?: string | null
          documents_enabled?: boolean
          id?: string
          instagram?: string | null
          is_demo?: boolean
          join_code: string
          name: string
          owner_id: string
          prizes?: string | null
          rules_text?: string | null
          shield_url?: string | null
          slug: string
          sponsors?: Json
          status?: Database["public"]["Enums"]["tournament_status"]
          updated_at?: string
          venue_ids?: string[]
          zone: string
        }
        Update: {
          accent_color?: string | null
          contact?: string | null
          created_at?: string
          description?: string | null
          documents_enabled?: boolean
          id?: string
          instagram?: string | null
          is_demo?: boolean
          join_code?: string
          name?: string
          owner_id?: string
          prizes?: string | null
          rules_text?: string | null
          shield_url?: string | null
          slug?: string
          sponsors?: Json
          status?: Database["public"]["Enums"]["tournament_status"]
          updated_at?: string
          venue_ids?: string[]
          zone?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      used_team_claim_codes: {
        Row: {
          code: string
          team_id: string
          used_at: string
        }
        Insert: {
          code: string
          team_id: string
          used_at?: string
        }
        Update: {
          code?: string
          team_id?: string
          used_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "used_team_claim_codes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_team_claim_codes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_profile_id: string
          blocker_profile_id: string
          created_at: string
          reason: string | null
        }
        Insert: {
          blocked_profile_id: string
          blocker_profile_id: string
          created_at?: string
          reason?: string | null
        }
        Update: {
          blocked_profile_id?: string
          blocker_profile_id?: string
          created_at?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_profile_id_fkey"
            columns: ["blocked_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocked_profile_id_fkey"
            columns: ["blocked_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocked_profile_id_fkey"
            columns: ["blocked_profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_profile_id_fkey"
            columns: ["blocker_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_profile_id_fkey"
            columns: ["blocker_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_profile_id_fkey"
            columns: ["blocker_profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      venue_requests: {
        Row: {
          created_at: string
          formats: Database["public"]["Enums"]["team_format"][]
          id: string
          kind: string
          lat: number | null
          lng: number | null
          location_source: string | null
          maps_url: string | null
          name: string
          notes: string | null
          profile_id: string
          province: string | null
          reject_reason: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          venue_id: string | null
          zone_id: string | null
        }
        Insert: {
          created_at?: string
          formats?: Database["public"]["Enums"]["team_format"][]
          id?: string
          kind: string
          lat?: number | null
          lng?: number | null
          location_source?: string | null
          maps_url?: string | null
          name: string
          notes?: string | null
          profile_id?: string
          province?: string | null
          reject_reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          venue_id?: string | null
          zone_id?: string | null
        }
        Update: {
          created_at?: string
          formats?: Database["public"]["Enums"]["team_format"][]
          id?: string
          kind?: string
          lat?: number | null
          lng?: number | null
          location_source?: string | null
          maps_url?: string | null
          name?: string
          notes?: string | null
          profile_id?: string
          province?: string | null
          reject_reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          venue_id?: string | null
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "venue_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "venue_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "venue_requests_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "v_venues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_requests_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_requests_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "v_venues"
            referencedColumns: ["zone_id"]
          },
          {
            foreignKeyName: "venue_requests_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
      venues: {
        Row: {
          address: string | null
          created_at: string
          formats: Database["public"]["Enums"]["team_format"][]
          google_cid: string | null
          id: string
          is_active: boolean
          lat: number
          lng: number
          name: string
          phone: string | null
          updated_at: string
          zone_id: string | null
        }
        Insert: {
          address?: string | null
          created_at?: string
          formats?: Database["public"]["Enums"]["team_format"][]
          google_cid?: string | null
          id?: string
          is_active?: boolean
          lat: number
          lng: number
          name: string
          phone?: string | null
          updated_at?: string
          zone_id?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          formats?: Database["public"]["Enums"]["team_format"][]
          google_cid?: string | null
          id?: string
          is_active?: boolean
          lat?: number
          lng?: number
          name?: string
          phone?: string | null
          updated_at?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "venues_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "v_venues"
            referencedColumns: ["zone_id"]
          },
          {
            foreignKeyName: "venues_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
      wo_claims: {
        Row: {
          admin_notes: string | null
          claimed_by: string
          claiming_team_id: string
          created_at: string
          id: string
          match_id: string
          mvp_id: string | null
          photo_url: string
          reason: string | null
          resolved_at: string | null
          resolved_by: string | null
          responded_at: string | null
          responded_by: string | null
          response_deadline: string | null
          response_photo_url: string | null
          response_text: string | null
          scorers: Json
          status: Database["public"]["Enums"]["wo_status"]
        }
        Insert: {
          admin_notes?: string | null
          claimed_by: string
          claiming_team_id: string
          created_at?: string
          id?: string
          match_id: string
          mvp_id?: string | null
          photo_url: string
          reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          responded_at?: string | null
          responded_by?: string | null
          response_deadline?: string | null
          response_photo_url?: string | null
          response_text?: string | null
          scorers?: Json
          status?: Database["public"]["Enums"]["wo_status"]
        }
        Update: {
          admin_notes?: string | null
          claimed_by?: string
          claiming_team_id?: string
          created_at?: string
          id?: string
          match_id?: string
          mvp_id?: string | null
          photo_url?: string
          reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          responded_at?: string | null
          responded_by?: string | null
          response_deadline?: string | null
          response_photo_url?: string | null
          response_text?: string | null
          scorers?: Json
          status?: Database["public"]["Enums"]["wo_status"]
        }
        Relationships: [
          {
            foreignKeyName: "wo_claims_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wo_claims_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wo_claims_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "wo_claims_claiming_team_id_fkey"
            columns: ["claiming_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wo_claims_claiming_team_id_fkey"
            columns: ["claiming_team_id"]
            isOneToOne: false
            referencedRelation: "v_team_ranking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wo_claims_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: true
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wo_claims_mvp_id_fkey"
            columns: ["mvp_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wo_claims_mvp_id_fkey"
            columns: ["mvp_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wo_claims_mvp_id_fkey"
            columns: ["mvp_id"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "wo_claims_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wo_claims_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wo_claims_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "wo_claims_responded_by_fkey"
            columns: ["responded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wo_claims_responded_by_fkey"
            columns: ["responded_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wo_claims_responded_by_fkey"
            columns: ["responded_by"]
            isOneToOne: false
            referencedRelation: "v_player_stats"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      zones: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          slug: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
        }
        Relationships: []
      }
    }
    Views: {
      profiles_public: {
        Row: {
          age: number | null
          avatar_url: string | null
          created_at: string | null
          favorite_team: string | null
          full_name: string | null
          gender: string | null
          id: string | null
          preferred_position:
            | Database["public"]["Enums"]["player_position"]
            | null
          strong_foot: string | null
          username: string | null
          zone: string | null
        }
        Insert: {
          age?: never
          avatar_url?: string | null
          created_at?: string | null
          favorite_team?: string | null
          full_name?: string | null
          gender?: never
          id?: string | null
          preferred_position?:
            | Database["public"]["Enums"]["player_position"]
            | null
          strong_foot?: string | null
          username?: string | null
          zone?: string | null
        }
        Update: {
          age?: never
          avatar_url?: string | null
          created_at?: string | null
          favorite_team?: string | null
          full_name?: string | null
          gender?: never
          id?: string | null
          preferred_position?:
            | Database["public"]["Enums"]["player_position"]
            | null
          strong_foot?: string | null
          username?: string | null
          zone?: string | null
        }
        Relationships: []
      }
      v_player_stats: {
        Row: {
          avatar_url: string | null
          full_name: string | null
          matches_played: number | null
          profile_id: string | null
          total_goals: number | null
          total_mvps: number | null
          total_wins: number | null
          username: string | null
        }
        Relationships: []
      }
      v_team_ranking: {
        Row: {
          category: Database["public"]["Enums"]["team_category"] | null
          draws: number | null
          elo_rating: number | null
          fair_play_score: number | null
          goal_diff: number | null
          goals_against: number | null
          goals_for: number | null
          id: string | null
          in_ranking: boolean | null
          losses: number | null
          name: string | null
          points: number | null
          preferred_format: Database["public"]["Enums"]["team_format"] | null
          shield_url: string | null
          wins: number | null
          zone: string | null
          zone_rank: number | null
        }
        Relationships: []
      }
      v_venues: {
        Row: {
          address: string | null
          formats: Database["public"]["Enums"]["team_format"][] | null
          id: string | null
          is_active: boolean | null
          lat: number | null
          lng: number | null
          name: string | null
          phone: string | null
          zone_id: string | null
          zone_name: string | null
          zone_slug: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_ambassador_terms: { Args: never; Returns: string }
      accept_challenge: { Args: { p_challenge_id: string }; Returns: Json }
      accept_tournament_proposal: {
        Args: { p_match_id: string; p_team_id: string }
        Returns: undefined
      }
      add_member_to_roster: {
        Args: { p_entry_id: string; p_profile_id: string }
        Returns: string
      }
      add_tournament_player: {
        Args: {
          p_display_name: string
          p_entry_id: string
          p_shirt_number?: number
        }
        Returns: string
      }
      add_tournament_sanction: {
        Args: {
          p_division_id: string
          p_kind: string
          p_matches?: number
          p_player_id?: string
          p_points?: number
          p_reason?: string
          p_team_id?: string
        }
        Returns: string
      }
      add_tournament_staff: {
        Args: {
          p_role: Database["public"]["Enums"]["tournament_staff_role"]
          p_tournament_id: string
          p_username: string
        }
        Returns: string
      }
      admin_approve_venue_request: {
        Args: {
          p_address: string
          p_formats: Database["public"]["Enums"]["team_format"][]
          p_id: string
          p_name: string
          p_zone_id: string
        }
        Returns: string
      }
      admin_connect_instagram_account: {
        Args: {
          p_access_token: string
          p_account_id: string
          p_expires_in_seconds: number
          p_ig_user_id: string
          p_username: string
        }
        Returns: undefined
      }
      admin_count_pending_venue_requests: { Args: never; Returns: number }
      admin_delete_account: {
        Args: { p_profile_id: string; p_reason: string }
        Returns: undefined
      }
      admin_disconnect_instagram_account: {
        Args: { p_account_id: string }
        Returns: undefined
      }
      admin_get_profile_gender: {
        Args: { p_profile_id: string }
        Returns: string
      }
      admin_get_suspension_status: {
        Args: { p_profile_ids: string[] }
        Returns: {
          banned_until: string
          is_suspended: boolean
          profile_id: string
        }[]
      }
      admin_link_venue_request: {
        Args: { p_id: string; p_venue_id: string }
        Returns: undefined
      }
      admin_list_venue_requests: { Args: { p_status?: string }; Returns: Json }
      admin_mark_ambassador_not_following: {
        Args: { p_profile_id: string }
        Returns: undefined
      }
      admin_reject_venue_request: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      admin_remove_reported_content: {
        Args: { p_report_id: string }
        Returns: undefined
      }
      admin_resolve_city_request: {
        Args: { p_id: string; p_zone_id: string }
        Returns: undefined
      }
      admin_resolve_dispute: {
        Args: {
          p_admin_notes?: string
          p_match_id: string
          p_resolution: string
        }
        Returns: Json
      }
      admin_set_admin_flag: {
        Args: { p_is_admin: boolean; p_profile_id: string }
        Returns: undefined
      }
      admin_set_ambassador_reward_status: {
        Args: { p_id: string; p_note?: string; p_status: string }
        Returns: undefined
      }
      admin_set_ambassador_status: {
        Args: { p_note: string; p_profile_id: string; p_status: string }
        Returns: undefined
      }
      admin_set_profile_gender: {
        Args: { p_gender: string; p_profile_id: string; p_reason: string }
        Returns: Json
      }
      admin_set_team_zone: {
        Args: { p_reason: string; p_team_id: string; p_zone: string }
        Returns: Json
      }
      admin_set_tournament_organizer: {
        Args: { p_enabled: boolean; p_profile_id: string }
        Returns: undefined
      }
      admin_set_venue_request_location: {
        Args: { p_id: string; p_lat: number; p_lng: number; p_source?: string }
        Returns: undefined
      }
      admin_suspend_user: {
        Args: { p_profile_id: string; p_reason?: string }
        Returns: undefined
      }
      admin_unban_user: {
        Args: { p_profile_id: string; p_reason?: string }
        Returns: undefined
      }
      admin_verify_ambassador_follow: {
        Args: { p_profile_id: string; p_verified: boolean }
        Returns: undefined
      }
      advance_bracket: {
        Args: { p_loser: string; p_match_id: string; p_winner: string }
        Returns: undefined
      }
      alert_rival_post: { Args: { p_team_id: string }; Returns: number }
      ambassador_bonus_allowed: {
        Args: { p_kind: string; p_profile_id: string }
        Returns: boolean
      }
      ambassador_eligible_teams: {
        Args: { p_profile_id: string }
        Returns: string[]
      }
      ambassador_played_with_other_team: {
        Args: { p_before: string; p_profile_id: string; p_team_id: string }
        Returns: boolean
      }
      ambassador_program_enabled: { Args: never; Returns: boolean }
      ambassador_require_admin: { Args: never; Returns: string }
      ambassador_required_members: {
        Args: { p_format: Database["public"]["Enums"]["team_format"] }
        Returns: number
      }
      ambassador_team_members_at: {
        Args: { p_at: string; p_team_id: string }
        Returns: string[]
      }
      ambassador_tournament_blocked: {
        Args: { p_ambassador_id: string; p_team_id: string }
        Returns: boolean
      }
      annul_tournament_match: {
        Args: { p_match_id: string; p_reason?: string }
        Returns: undefined
      }
      anonymize_account: {
        Args: { p_auth_user_id: string; p_profile_id: string; p_scope: string }
        Returns: undefined
      }
      apply_match_outcome: {
        Args: {
          p_at?: string
          p_match: Database["public"]["Tables"]["matches"]["Row"]
        }
        Returns: undefined
      }
      apply_tournament_result: {
        Args: {
          p_events: Json
          p_goals_a: number
          p_goals_b: number
          p_match_id: string
          p_wo: string
        }
        Returns: undefined
      }
      assert_can_load_result: {
        Args: { p_match: Database["public"]["Tables"]["matches"]["Row"] }
        Returns: undefined
      }
      assert_checkin_window: {
        Args: { p_scheduled_at: string }
        Returns: undefined
      }
      assert_mixed_roster: {
        Args: {
          p_format: Database["public"]["Enums"]["team_format"]
          p_own: boolean
          p_team_id: string
        }
        Returns: undefined
      }
      assert_ranking_same_category: {
        Args: { p_own_team_id: string; p_rival_team_id: string }
        Returns: undefined
      }
      assert_roster_edit: { Args: { p_entry_id: string }; Returns: string }
      assert_roster_slot: { Args: { p_entry_id: string }; Returns: undefined }
      assert_team_zone_change_allowed: {
        Args: { p_is_update: boolean; p_team_id: string; p_zone: string }
        Returns: undefined
      }
      assert_tournament_staff: {
        Args: {
          p_min: Database["public"]["Enums"]["tournament_staff_role"]
          p_tournament_id: string
        }
        Returns: Database["public"]["Enums"]["tournament_staff_role"]
      }
      assert_view_tournament: {
        Args: { p_tournament_id: string }
        Returns: undefined
      }
      avatar_file_in_open_report: { Args: { p_path: string }; Returns: boolean }
      avatar_object_path: { Args: { p_stored: string }; Returns: string }
      block_user: {
        Args: { p_blocked_profile_id: string; p_reason?: string }
        Returns: undefined
      }
      blocks_exist_between: {
        Args: { p_a: string; p_b: string }
        Returns: boolean
      }
      bracket_build_skeleton: {
        Args: {
          p_bracket: string
          p_size: number
          p_stage_id: string
          p_third: boolean
        }
        Returns: undefined
      }
      bracket_layout: { Args: { p_seeds: Json }; Returns: Json }
      bracket_layout_size: { Args: { p_n: number }; Returns: number }
      bracket_make_match: { Args: { p_slot_id: string }; Returns: string }
      bracket_match_winner: { Args: { p_match_id: string }; Returns: string }
      bracket_plata_per_group: { Args: { p_stage_id: string }; Returns: number }
      bracket_round_name: { Args: { p_matches: number }; Returns: string }
      bracket_seed_first_round: {
        Args: { p_bracket: string; p_stage_id: string; p_teams: string[] }
        Returns: number
      }
      bracket_seed_positions: { Args: { p_size: number }; Returns: number[] }
      bracket_seed_snapshot: {
        Args: { p_limit: number; p_stage_id: string }
        Returns: Json
      }
      bracket_targets: {
        Args: { p_match_id: string }
        Returns: {
          side_a: boolean
          slot_id: string
          who: string
        }[]
      }
      calculate_elo_delta: {
        Args: { loser_elo: number; winner_elo: number }
        Returns: number
      }
      can_see_player_names: {
        Args: { p_team_id: string; p_tournament_id: string }
        Returns: boolean
      }
      can_see_tournaments: { Args: never; Returns: boolean }
      can_upload_tournament_shield: { Args: never; Returns: boolean }
      can_view_tournament: {
        Args: { p_tournament_id: string }
        Returns: boolean
      }
      cancel_tournament_live: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      check_bracket_penalties: {
        Args: {
          p_goals_a: number
          p_goals_b: number
          p_match_id: string
          p_pen_a: number
          p_pen_b: number
          p_wo: string
        }
        Returns: boolean
      }
      checkin_geofence_radius_m: { Args: never; Returns: number }
      checkin_min_players: {
        Args: { p_format: Database["public"]["Enums"]["team_format"] }
        Returns: number
      }
      checkin_team: {
        Args: {
          p_lat?: number
          p_lng?: number
          p_match_id: string
          p_team_id: string
        }
        Returns: Json
      }
      claim_review_prompt: {
        Args: { p_app_version: string; p_platform: string; p_trigger: string }
        Returns: boolean
      }
      claim_tournament_notice: {
        Args: { p_kind: string; p_ref?: string; p_tournament_id: string }
        Returns: boolean
      }
      claim_tournament_team: {
        Args: { p_code: string; p_player_id?: string }
        Returns: string
      }
      claim_wo: {
        Args: {
          p_match_id: string
          p_mvp_id?: string
          p_photo_url: string
          p_reason: string
          p_scorers?: Json
          p_team_id: string
        }
        Returns: string
      }
      close_bracket_match: {
        Args: {
          p_goals_a: number
          p_goals_b: number
          p_match_id: string
          p_pen_a: number
          p_pen_b: number
          p_wo: string
        }
        Returns: undefined
      }
      close_rival_post: { Args: { p_team_id: string }; Returns: undefined }
      compute_stint_stats: {
        Args: {
          p_from: string
          p_profile_id: string
          p_team_id: string
          p_to: string
        }
        Returns: Json
      }
      confirm_match_proposal: {
        Args: { p_match_id: string; p_proposal_id: string }
        Returns: undefined
      }
      contains_banned_word: { Args: { p_text: string }; Returns: boolean }
      content_weekly_highlights: {
        Args: { p_from?: string; p_to?: string }
        Returns: Json
      }
      correct_tournament_result: {
        Args: {
          p_events?: Json
          p_goals_a: number
          p_goals_b: number
          p_match_id: string
          p_penalties_a?: number
          p_penalties_b?: number
          p_wo?: string
        }
        Returns: undefined
      }
      create_bracket: {
        Args: { p_plata?: string[]; p_slots: string[]; p_stage_id: string }
        Returns: number
      }
      create_tournament: {
        Args: { p_description?: string; p_name: string; p_zone: string }
        Returns: string
      }
      create_tournament_match: {
        Args: {
          p_round_id: string
          p_scheduled_at?: string
          p_team_a: string
          p_team_b: string
          p_venue_id?: string
        }
        Returns: string
      }
      create_tournament_round: {
        Args: { p_group_label?: string; p_name?: string; p_stage_id: string }
        Returns: string
      }
      create_tournament_team: {
        Args: { p_division_id: string; p_name: string; p_shield_url?: string }
        Returns: string
      }
      current_profile_id: { Args: never; Returns: string }
      dashboard_activity_timeseries: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          day: string
          matches_created: number
          matches_finished: number
          matches_scheduled: number
          tournament_finished: number
        }[]
      }
      dashboard_ambassador_rewards: {
        Args: never
        Returns: {
          ambassador_full_name: string
          ambassador_profile_id: string
          ambassador_username: string
          amount: number
          counted_members: number
          created_at: string
          finished_at: string
          follow_verified: boolean
          format: string
          id: string
          instagram: string
          kind: string
          match_id: string
          note: string
          paid_at: string
          payout_alias: string
          rival_team_name: string
          status: string
          team_name: string
        }[]
      }
      dashboard_ambassador_summary: {
        Args: never
        Returns: {
          ambassadors: number
          committed: number
          enabled: boolean
          paid: number
          pending_follow_checks: number
          slots_total: number
          slots_used: number
        }[]
      }
      dashboard_ambassadors: {
        Args: never
        Returns: {
          accepted_at: string
          debut_state: string
          earned: number
          email: string
          follow_missing_at: string
          follow_verified_at: string
          full_name: string
          instagram: string
          own_team_name: string
          paid: number
          payout_alias: string
          profile_id: string
          show_in_ranking: boolean
          status: string
          teams_brought: number
          username: string
        }[]
      }
      dashboard_attribution_stats: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          signups: number
          utm_campaign: string
          utm_source: string
        }[]
      }
      dashboard_checkin_timeseries: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          checkins: number
          day: string
          participants: number
        }[]
      }
      dashboard_feedback_inbox: {
        Args: { limit_val?: number; offset_val?: number }
        Returns: {
          avatar_url: string
          created_at: string
          full_name: string
          id: string
          message: string
          profile_id: string
          username: string
        }[]
      }
      dashboard_growth_summary: {
        Args: never
        Returns: {
          matches_count: number
          profiles_count: number
          teams_count: number
        }[]
      }
      dashboard_growth_timeseries: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          day: string
          signups: number
          teams: number
        }[]
      }
      dashboard_instagram_insights: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          accounts_engaged: number
          comments: number
          day: string
          likes: number
          profile_views: number
          reach: number
          saves: number
          shares: number
          total_interactions: number
          views: number
          website_clicks: number
        }[]
      }
      dashboard_instagram_posts: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          avg_watch_ms: number
          caption: string
          captured_at: string
          comments: number
          likes: number
          media_id: string
          media_type: string
          permalink: string
          posted_at: string
          reach: number
          saved: number
          shares: number
          total_interactions: number
          views: number
        }[]
      }
      dashboard_journey: {
        Args: { p_from?: string; p_to?: string; p_zone?: string }
        Returns: Json
      }
      dashboard_link_clicks: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          android: number
          channel: string
          clicks: number
          ios: number
          otro: number
        }[]
      }
      dashboard_logs_timeseries: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          day: string
          error_count: number
          info_count: number
          warn_count: number
        }[]
      }
      dashboard_market_timeseries: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          applications: number
          day: string
          player_posts: number
          team_posts: number
        }[]
      }
      dashboard_matches_by_status: {
        Args: never
        Returns: {
          matches_count: number
          status: Database["public"]["Enums"]["match_status"]
        }[]
      }
      dashboard_overview_kpis: {
        Args: never
        Returns: {
          active_teams: number
          checkin_rate_30d: number
          disputes_pending: number
          errors_24h: number
          errors_prev_24h: number
          matches_created_7d: number
          matches_created_prev_7d: number
          matches_live: number
          matches_today: number
          matches_upcoming_7d: number
          reports_pending: number
          signups_7d: number
          signups_prev_7d: number
          total_teams: number
          wo_claims_pending: number
        }[]
      }
      dashboard_referral_summary: {
        Args: never
        Returns: {
          ambassador_count: number
          referral_rate: number
          referred_count: number
          referrer_count: number
          total_profiles: number
        }[]
      }
      dashboard_retention_cohorts: {
        Args: { p_weeks?: number }
        Returns: {
          cohort_size: number
          cohort_week: string
          mature_28d: boolean
          mature_7d: boolean
          played_28d: number
          played_7d: number
        }[]
      }
      dashboard_share_summary: {
        Args: never
        Returns: {
          content_type: string
          destination: string
          share_count: number
          sharer_count: number
          window_days: number
        }[]
      }
      dashboard_social_timeseries: {
        Args: { p_from?: string; p_platform: string; p_to?: string }
        Returns: {
          day: string
          engagements: number
          followers: number
          following: number
          posts_count: number
          profile_views: number
          reach: number
          views: number
        }[]
      }
      dashboard_stuck_matches: {
        Args: { p_zone?: string }
        Returns: {
          match_id: string
          match_type: Database["public"]["Enums"]["match_type"]
          members_a: number
          members_b: number
          needed: number
          reason: string
          since: string
          team_a: string
          team_b: string
          zone: string
        }[]
      }
      dashboard_team_squads: {
        Args: never
        Returns: {
          teams_2plus_7d_ago: number
          teams_2plus_now: number
          teams_solo_now: number
        }[]
      }
      dashboard_test_profiles: { Args: never; Returns: string[] }
      dashboard_top_referrers: {
        Args: { p_limit?: number }
        Returns: {
          full_name: string
          is_ambassador: boolean
          profile_id: string
          referred_count: number
          username: string
        }[]
      }
      dashboard_tournament_organizers: {
        Args: never
        Returns: {
          enabled_at: string
          full_name: string
          profile_id: string
          revoked_at: string
          tournaments: Json
          username: string
        }[]
      }
      dashboard_users_list: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_status?: string
        }
        Returns: {
          avatar_url: string
          banned_until: string
          created_at: string
          full_name: string
          is_admin: boolean
          is_suspended: boolean
          matches_count: number
          profile_id: string
          referred_by_username: string
          teams_count: number
          total_count: number
          username: string
          zone: string
        }[]
      }
      deactivate_expired_market_posts: { Args: never; Returns: undefined }
      default_shield_preset: { Args: { p_team_id: string }; Returns: string }
      delete_own_account: { Args: never; Returns: undefined }
      delete_tournament_match: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      delete_tournament_sanction: {
        Args: { p_sanction_id: string }
        Returns: undefined
      }
      division_honors: {
        Args: { p_division_id: string }
        Returns: {
          kind: string
          player_id: string
          team_id: string
        }[]
      }
      division_tournament: { Args: { p_division_id: string }; Returns: string }
      elo_delta: {
        Args: { p_elo_rival: number; p_elo_self: number; p_score: number }
        Returns: number
      }
      enqueue_match_reminders: { Args: never; Returns: undefined }
      enqueue_moderation_alerts: { Args: never; Returns: undefined }
      enqueue_season_expiry_reminder: { Args: never; Returns: undefined }
      ensure_team_ranking_row: {
        Args: {
          p_format: Database["public"]["Enums"]["team_format"]
          p_team_id: string
        }
        Returns: undefined
      }
      entry_documents_enabled: {
        Args: { p_entry_id: string }
        Returns: boolean
      }
      entry_sheet_players: {
        Args: { p_entry_id: string; p_match_id: string }
        Returns: Json
      }
      entry_tournament: { Args: { p_entry_id: string }; Returns: string }
      expel_tournament_team: {
        Args: { p_entry_id: string; p_reason: string }
        Returns: undefined
      }
      expire_join_requests: { Args: never; Returns: number }
      fair_play_absence_penalty: { Args: { p_reason: string }; Returns: number }
      find_team_by_claim_code: { Args: { p_code: string }; Returns: Json }
      find_tournament_by_code: { Args: { p_code: string }; Returns: Json }
      format_gap: {
        Args: {
          p_a: Database["public"]["Enums"]["team_format"]
          p_b: Database["public"]["Enums"]["team_format"]
        }
        Returns: number
      }
      generate_league_fixture: {
        Args: { p_options: Json; p_stage_id: string }
        Returns: number
      }
      geo_distance_km: {
        Args: { p_lat1: number; p_lat2: number; p_lng1: number; p_lng2: number }
        Returns: number
      }
      geo_distance_m: {
        Args: { p_lat1: number; p_lat2: number; p_lng1: number; p_lng2: number }
        Returns: number
      }
      get_disputed_matches: {
        Args: never
        Returns: {
          format: Database["public"]["Enums"]["team_format"]
          match_id: string
          match_type: Database["public"]["Enums"]["match_type"]
          scheduled_at: string
          team_a_fps: number
          team_a_goals: number
          team_a_goals_against: number
          team_a_id: string
          team_a_name: string
          team_a_votes: number
          team_b_fps: number
          team_b_goals: number
          team_b_goals_against: number
          team_b_id: string
          team_b_name: string
          team_b_votes: number
        }[]
      }
      get_division_bracket: { Args: { p_division_id: string }; Returns: Json }
      get_division_entries: {
        Args: { p_division_id: string }
        Returns: {
          entry_id: string
          group_label: string
          player_count: number
          players_with_account: number
          shield_url: string
          status: Database["public"]["Enums"]["tournament_entry_status"]
          team_id: string
          team_name: string
          tournament_only: boolean
        }[]
      }
      get_division_fixture: {
        Args: { p_division_id: string }
        Returns: {
          goals_a: number
          goals_b: number
          group_label: string
          match_id: string
          match_type: Database["public"]["Enums"]["match_type"]
          penalties_a: number
          penalties_b: number
          round_id: string
          round_name: string
          round_number: number
          scheduled_at: string
          stage_kind: string
          stage_name: string
          status: Database["public"]["Enums"]["match_status"]
          team_a_id: string
          team_a_name: string
          team_a_shield: string
          team_b_id: string
          team_b_name: string
          team_b_shield: string
          venue_name: string
        }[]
      }
      get_division_pending_validations: {
        Args: { p_division_id: string }
        Returns: {
          differs: boolean
          last_at: string
          match_id: string
          proposals: number
        }[]
      }
      get_division_sanctions: {
        Args: { p_division_id: string }
        Returns: {
          created_at: string
          id: string
          kind: string
          matches: number
          player_id: string
          player_name: string
          points: number
          reason: string
          remaining: number
          served: number
          source: string
          source_match_id: string
          team_id: string
          team_name: string
        }[]
      }
      get_division_scorers: {
        Args: { p_division_id: string; p_limit?: number }
        Returns: {
          display_name: string
          goals: number
          player_id: string
          position: number
          profile_id: string
          team_id: string
          team_name: string
        }[]
      }
      get_division_standings: {
        Args: { p_division_id: string }
        Returns: {
          drawn: number
          fair_play: number
          goal_diff: number
          goals_against: number
          goals_for: number
          group_label: string
          lost: number
          played: number
          points: number
          position: number
          shield_url: string
          team_id: string
          team_name: string
          tie_from: number
          tie_resolved: boolean
          won: number
        }[]
      }
      get_division_stats: {
        Args: { p_division_id: string; p_limit?: number }
        Returns: {
          kind: string
          played: number
          player_id: string
          player_name: string
          position: number
          shield_url: string
          team_id: string
          team_name: string
          total: number
        }[]
      }
      get_entry_documents: {
        Args: { p_entry_id: string }
        Returns: {
          document: string
          player_id: string
        }[]
      }
      get_entry_players: {
        Args: { p_entry_id: string }
        Returns: {
          display_name: string
          goals: number
          player_id: string
          profile_id: string
          shirt_number: number
        }[]
      }
      get_entry_roster: { Args: { p_entry_id: string }; Returns: Json }
      get_entry_sanctions: {
        Args: { p_entry_id: string }
        Returns: {
          id: string
          kind: string
          matches: number
          player_id: string
          player_name: string
          points: number
          reason: string
          remaining: number
          served: number
        }[]
      }
      get_favorite_team_census: {
        Args: never
        Returns: {
          fans: number
          percentage: number
          team_name: string
        }[]
      }
      get_instagram_token: {
        Args: { p_account_id: string }
        Returns: {
          access_token: string
          ig_user_id: string
          token_expires_at: string
        }[]
      }
      get_join_request_applicant_push_token: {
        Args: { p_request_id: string }
        Returns: string
      }
      get_market_inbox: {
        Args: { p_profile_id: string }
        Returns: {
          created_at: string
          id: string
          last_msg_at: string
          last_msg_content: string
          last_msg_sender: string
          last_read_at: string
          player_avatar: string
          player_full_name: string
          player_id: string
          team_id: string
          team_name: string
          team_shield: string
          type: string
        }[]
      }
      get_match_checkins: {
        Args: { p_match_id: string }
        Returns: {
          created_at: string
          distance_m: number
          team_id: string
        }[]
      }
      get_match_detail: {
        Args: { p_match_id: string; p_team_id: string }
        Returns: Json
      }
      get_match_proposals: {
        Args: { p_match_id: string }
        Returns: {
          created_at: string
          events: Json
          goals_a: number
          goals_b: number
          penalties_a: number
          penalties_b: number
          submitted_by_name: string
          team_id: string
          team_name: string
          wo: string
        }[]
      }
      get_match_scorers: {
        Args: { p_match_id: string; p_team_id: string }
        Returns: {
          full_name: string
          goals_count: number
          player_id: string
        }[]
      }
      get_match_sheets: { Args: { p_match_ids: string[] }; Returns: Json }
      get_match_suspended_players: {
        Args: { p_match_id: string }
        Returns: {
          player_id: string
          remaining: number
          team_id: string
        }[]
      }
      get_mixed_composition_status: {
        Args: {
          p_format?: Database["public"]["Enums"]["team_format"]
          p_team_id: string
        }
        Returns: Json
      }
      get_my_ambassador_overview: { Args: never; Returns: Json }
      get_my_matches: {
        Args: { p_team_id: string }
        Returns: {
          checkin_team_a_at: string
          checkin_team_b_at: string
          finished_at: string
          format: Database["public"]["Enums"]["team_format"]
          has_pending_cancellation: boolean
          id: string
          location: string
          match_type: Database["public"]["Enums"]["match_type"]
          proposal_format: Database["public"]["Enums"]["team_format"]
          proposal_from_team_id: string
          proposal_id: string
          proposal_location: string
          proposal_scheduled_at: string
          proposal_status: Database["public"]["Enums"]["proposal_status"]
          result_team_a: number
          result_team_b: number
          scheduled_at: string
          signal_amount: number
          started_at: string
          status: Database["public"]["Enums"]["match_status"]
          team_a_elo: number
          team_a_id: string
          team_a_name: string
          team_a_shield_url: string
          team_b_elo: number
          team_b_id: string
          team_b_name: string
          team_b_shield_url: string
          total_cost: number
          tournament_id: string
          tournament_name: string
          unique_code: string
          venue_id: string
          venue_name: string
        }[]
      }
      get_my_tournament_invites: {
        Args: { p_tournament_id?: string }
        Returns: {
          division_id: string
          division_name: string
          entry_id: string
          team_id: string
          team_name: string
          tournament_id: string
          tournament_name: string
        }[]
      }
      get_my_tournament_links: {
        Args: never
        Returns: {
          link: string
          tournament_id: string
        }[]
      }
      get_my_tournaments: {
        Args: never
        Returns: {
          id: string
          my_role: Database["public"]["Enums"]["tournament_staff_role"]
          name: string
          shield_url: string
          status: Database["public"]["Enums"]["tournament_status"]
        }[]
      }
      get_nearest_venues: {
        Args: { p_lat: number; p_limit?: number; p_lng: number }
        Returns: {
          address: string
          distance_km: number
          formats: Database["public"]["Enums"]["team_format"][]
          id: string
          lat: number
          lng: number
          name: string
          phone: string
          zone_id: string
        }[]
      }
      get_own_profile: {
        Args: never
        Returns: {
          auth_user_id: string
          avatar_url: string | null
          created_at: string
          date_of_birth: string | null
          expo_push_token: string | null
          favorite_team: string | null
          full_name: string
          gender: string | null
          id: string
          is_admin: boolean
          preferred_position: Database["public"]["Enums"]["player_position"]
          referred_by: string | null
          strong_foot: string | null
          updated_at: string
          username: string
          zone: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_pending_wo_claims: {
        Args: never
        Returns: {
          claim_id: string
          claiming_checkin_at: string
          claiming_checkins: number
          claiming_team_id: string
          claiming_team_name: string
          created_at: string
          match_id: string
          mvp_id: string
          mvp_name: string
          opponent_checkin_at: string
          opponent_checkins: number
          opponent_team_name: string
          photo_url: string
          reason: string
          responded_at: string
          responded_by_name: string
          response_deadline: string
          response_photo_url: string
          response_text: string
          scheduled_at: string
          scorers: Json
        }[]
      }
      get_player_badges: {
        Args: { p_profile_id: string }
        Returns: {
          criteria_description: string
          entity_type: string
          icon_url: string
          id: string
          is_earned: boolean
          name: string
          slug: string
        }[]
      }
      get_player_career: { Args: { p_profile_id: string }; Returns: Json }
      get_player_global_stats: { Args: { p_profile_id: string }; Returns: Json }
      get_player_leaderboard: {
        Args: {
          p_category?: Database["public"]["Enums"]["team_category"]
          p_format?: Database["public"]["Enums"]["team_format"]
          p_limit?: number
          p_offset?: number
          p_season_id?: string
          p_stat: string
          p_zone?: string
        }
        Returns: {
          avatar_url: string
          full_name: string
          profile_id: string
          rank_position: number
          team_id: string
          team_name: string
          username: string
          value: number
          zone: string
        }[]
      }
      get_profile_tournaments: {
        Args: { p_profile_id: string }
        Returns: {
          division_name: string
          entry_id: string
          goals: number
          honors: string[]
          mvps: number
          reds: number
          shield_url: string
          status: Database["public"]["Enums"]["tournament_status"]
          team_name: string
          team_shield: string
          tournament_id: string
          tournament_name: string
          yellows: number
        }[]
      }
      get_rival_post_team_ids: { Args: never; Returns: string[] }
      get_rival_posts: {
        Args: {
          p_format?: Database["public"]["Enums"]["team_format"]
          p_only_team_id?: string
          p_viewer_team_id?: string
          p_zone?: string
        }
        Returns: {
          alerted_count: number
          category: Database["public"]["Enums"]["team_category"]
          days: number[]
          distance_km: number
          elo_rating: number
          expires_at: string
          format: Database["public"]["Enums"]["team_format"]
          is_own: boolean
          match_date: string
          match_time: string
          match_type_pref: string
          matches_played: number
          member_count: number
          note: string
          post_zone: string
          published_at: string
          shield_url: string
          team_id: string
          team_name: string
          team_zone: string
          time_slots: string[]
          venue_id: string
          venue_name: string
          when_label: string
        }[]
      }
      get_suggested_rivals: {
        Args: { p_limit?: number; p_only_active?: boolean; p_team_id: string }
        Returns: {
          distance_km: number
          elo_rating: number
          has_rival_post: boolean
          last_active_at: string
          matches_played: number
          member_count: number
          preferred_format: Database["public"]["Enums"]["team_format"]
          reasons: string[]
          rival_post_when: string
          score: number
          shield_url: string
          team_id: string
          team_name: string
          zone: string
        }[]
      }
      get_team_activity: { Args: { p_team_id: string }; Returns: string }
      get_team_badges: {
        Args: { p_team_id: string }
        Returns: {
          criteria_description: string
          entity_type: string
          icon_url: string
          id: string
          is_earned: boolean
          name: string
          slug: string
        }[]
      }
      get_team_challenges_inbox: {
        Args: { p_team_id: string }
        Returns: {
          challenge_id: string
          created_at: string
          creator_name: string
          direction: string
          match_type: Database["public"]["Enums"]["match_type"]
          opponent_elo: number
          opponent_shield_url: string
          opponent_team_id: string
          opponent_team_name: string
          status: string
        }[]
      }
      get_team_create_ambassador_prefill: { Args: never; Returns: string }
      get_team_h2h: {
        Args: { p_team_a_id: string; p_team_b_id: string }
        Returns: {
          match_id: string
          match_type: Database["public"]["Enums"]["match_type"]
          scheduled_at: string
          status: Database["public"]["Enums"]["match_status"]
          team_a_goals: number
          team_a_id: string
          team_a_name: string
          team_b_goals: number
          team_b_id: string
          team_b_name: string
        }[]
      }
      get_team_member_push_token: {
        Args: { p_profile_id: string; p_team_id: string }
        Returns: string
      }
      get_team_ranking: {
        Args: {
          p_category?: Database["public"]["Enums"]["team_category"]
          p_format?: Database["public"]["Enums"]["team_format"]
          p_zone?: string
        }
        Returns: {
          category: Database["public"]["Enums"]["team_category"]
          elo_rating: number
          fair_play_score: number
          matches_played: number
          preferred_format: Database["public"]["Enums"]["team_format"]
          rank_position: number
          season_draws: number
          season_losses: number
          season_wins: number
          shield_url: string
          team_id: string
          team_name: string
          zone: string
        }[]
      }
      get_team_tournament_honors: {
        Args: { p_team_id: string }
        Returns: {
          division_name: string
          kind: string
          shield_url: string
          tournament_id: string
          tournament_name: string
        }[]
      }
      get_team_tournaments: {
        Args: { p_team_id: string }
        Returns: {
          division_id: string
          division_name: string
          next_match_at: string
          next_rival_name: string
          position: number
          shield_url: string
          tournament_id: string
          tournament_name: string
        }[]
      }
      get_tournament: { Args: { p_tournament_id: string }; Returns: Json }
      get_tournament_close_check: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      get_tournament_entry: { Args: { p_entry_id: string }; Returns: Json }
      get_tournament_follow: {
        Args: { p_tournament_id: string }
        Returns: {
          followers: number
          link: string
        }[]
      }
      get_tournament_live: {
        Args: { p_tournament_id: string }
        Returns: {
          division_id: string
          goals_a: number
          goals_b: number
          match_id: string
          started_at: string
          team_a_id: string
          team_a_name: string
          team_a_shield: string
          team_b_id: string
          team_b_name: string
          team_b_shield: string
        }[]
      }
      get_tournament_match: { Args: { p_match_id: string }; Returns: Json }
      get_tournament_staff: {
        Args: { p_tournament_id: string }
        Returns: {
          avatar_url: string
          full_name: string
          profile_id: string
          role: Database["public"]["Enums"]["tournament_staff_role"]
          username: string
        }[]
      }
      get_unread_market_chat_count: {
        Args: { p_profile_id: string }
        Returns: number
      }
      get_used_claim_code: { Args: { p_code: string }; Returns: Json }
      grant_captain_role: {
        Args: { p_new_captain_profile_id: string; p_team_id: string }
        Returns: Json
      }
      has_block_with: { Args: { p_other: string }; Returns: boolean }
      has_feature: { Args: { p_feature: string }; Returns: boolean }
      hide_unanswered_team_posts: { Args: never; Returns: number }
      invite_team_to_tournament: {
        Args: { p_division_id: string; p_team_id: string }
        Returns: string
      }
      is_power_of_two: { Args: { p_n: number }; Returns: boolean }
      is_ranking_match_allowed: {
        Args: { p_season_id: string; p_team_a_id: string; p_team_b_id: string }
        Returns: boolean
      }
      is_team_captain: { Args: { p_team_id: string }; Returns: boolean }
      is_tournament_organizer: { Args: never; Returns: boolean }
      is_tournament_staff_anywhere: { Args: never; Returns: boolean }
      join_match_as_guest: {
        Args: { p_team_side: string; p_unique_code: string }
        Returns: Json
      }
      join_team_if_free: {
        Args: { p_profile_id: string; p_team_id: string }
        Returns: boolean
      }
      leave_team_as_member: { Args: { p_team_id: string }; Returns: Json }
      list_my_blocks: {
        Args: never
        Returns: {
          avatar_url: string
          created_at: string
          full_name: string
          profile_id: string
          reason: string
          username: string
        }[]
      }
      list_tournaments: {
        Args: { p_zone?: string }
        Returns: {
          division_names: string[]
          id: string
          name: string
          shield_url: string
          status: Database["public"]["Enums"]["tournament_status"]
          team_count: number
          zone: string
        }[]
      }
      lista_nombres: { Args: { p_nombres: string[] }; Returns: string }
      load_tournament_result: {
        Args: {
          p_action: string
          p_actor: string
          p_events: Json
          p_goals_a: number
          p_goals_b: number
          p_match_id: string
          p_payload: Json
          p_penalties_a: number
          p_penalties_b: number
          p_wo: string
        }
        Returns: undefined
      }
      log_checkin_distance: {
        Args: {
          p_distance_m: number
          p_match_id: string
          p_profile_id: string
          p_radius_m: number
          p_source: string
          p_team_id: string
          p_venue_id: string
        }
        Returns: undefined
      }
      log_link_click: {
        Args: { p_channel: string; p_platform: string }
        Returns: undefined
      }
      mark_instagram_sync: {
        Args: { p_account_id: string; p_error?: string }
        Returns: undefined
      }
      match_guest_code_expires_at: {
        Args: { p_created_at: string; p_scheduled_at: string }
        Returns: string
      }
      match_has_result: { Args: { p_match_id: string }; Returns: boolean }
      match_schedule_conflict: {
        Args: {
          p_duration_minutes: number
          p_match_id: string
          p_start: string
          p_team_ids: string[]
        }
        Returns: string
      }
      mixed_composition_applies: {
        Args: { p_team_id: string }
        Returns: boolean
      }
      mixed_composition_eval: {
        Args: {
          p_format?: Database["public"]["Enums"]["team_format"]
          p_profile_ids: string[]
        }
        Returns: Json
      }
      mixed_composition_missing_text: {
        Args: { p_eval: Json }
        Returns: string
      }
      normalize_for_filter: { Args: { p_text: string }; Returns: string }
      notify_admins_venue_requests: { Args: never; Returns: number }
      notify_bracket_teams: { Args: { p_stage_id: string }; Returns: undefined }
      notify_tournament_followers_results: { Args: never; Returns: number }
      notify_tournament_profiles: {
        Args: {
          p_body: string
          p_profiles: string[]
          p_title: string
          p_url: string
        }
        Returns: number
      }
      nudge_new_profiles: { Args: never; Returns: number }
      nudge_solo_team_captains: { Args: never; Returns: number }
      proposals_payload: { Args: { p_match_id: string }; Returns: Json }
      propose_bracket: { Args: { p_stage_id: string }; Returns: Json }
      propose_tournament_result: {
        Args: {
          p_events?: Json
          p_goals_a: number
          p_goals_b: number
          p_match_id: string
          p_penalties_a?: number
          p_penalties_b?: number
          p_wo?: string
        }
        Returns: string
      }
      public_ambassador_board: { Args: { p_limit?: number }; Returns: Json }
      publish_rival_post: {
        Args: {
          p_days?: number[]
          p_format: Database["public"]["Enums"]["team_format"]
          p_match_date?: string
          p_match_time?: string
          p_match_type_pref?: string
          p_note?: string
          p_team_id: string
          p_time_slots?: string[]
          p_venue_id?: string
          p_zone: string
        }
        Returns: Json
      }
      recalculate_team_fps: { Args: { p_team_id: string }; Returns: undefined }
      reject_tournament_proposals: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      remind_join_requests: { Args: never; Returns: number }
      remind_pending_challenges: { Args: never; Returns: number }
      remind_uncoordinated_matches: { Args: never; Returns: number }
      remove_team_member: {
        Args: { p_profile_id: string; p_team_id: string }
        Returns: Json
      }
      remove_tournament_player: {
        Args: { p_player_id: string }
        Returns: undefined
      }
      remove_tournament_staff: {
        Args: { p_profile_id: string; p_tournament_id: string }
        Returns: undefined
      }
      request_avatar_file_deletion: {
        Args: { p_context?: Json; p_paths: string[] }
        Returns: number
      }
      request_match_cancellation: {
        Args: {
          p_match_id: string
          p_notes?: string
          p_reason: string
          p_team_id: string
        }
        Returns: undefined
      }
      request_shield_file_deletion: {
        Args: { p_context?: Json; p_paths: string[] }
        Returns: number
      }
      request_tournament_entry: {
        Args: { p_division_id: string; p_join_code: string; p_team_id: string }
        Returns: string
      }
      request_tournament_player_claim: {
        Args: { p_player_id: string }
        Returns: string
      }
      resolve_match: { Args: { p_match_id: string }; Returns: undefined }
      resolve_tournament_player_claim: {
        Args: { p_approve: boolean; p_claim_id: string }
        Returns: undefined
      }
      resolve_wo_claim: {
        Args: { p_admin_notes?: string; p_approve: boolean; p_claim_id: string }
        Returns: undefined
      }
      respond_to_cancellation_request: {
        Args: { p_accept: boolean; p_request_id: string }
        Returns: string
      }
      respond_tournament_entry: {
        Args: { p_accept: boolean; p_entry_id: string }
        Returns: undefined
      }
      respond_wo_claim: {
        Args: { p_claim_id: string; p_photo_url?: string; p_text: string }
        Returns: undefined
      }
      restore_tournament_player: {
        Args: { p_player_id: string }
        Returns: undefined
      }
      retry_pending_pushes: { Args: { p_limit?: number }; Returns: number }
      revert_bracket_advance: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      revert_tournament_match: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      rival_post_when: {
        Args: {
          p_days: number[]
          p_match_date: string
          p_match_time: string
          p_slots: string[]
        }
        Returns: string
      }
      roster_access: { Args: { p_entry_id: string }; Returns: string }
      sanction_served: {
        Args: {
          p_before?: string
          p_s: Database["public"]["Tables"]["tournament_sanctions"]["Row"]
        }
        Returns: number
      }
      save_own_profile: {
        Args: {
          p_date_of_birth: string
          p_expo_push_token?: string
          p_favorite_team?: string
          p_full_name: string
          p_gender: string
          p_preferred_position: Database["public"]["Enums"]["player_position"]
          p_strong_foot: string
          p_username: string
          p_zone: string
        }
        Returns: string
      }
      search_teams: {
        Args: {
          p_category?: Database["public"]["Enums"]["team_category"]
          p_format?: Database["public"]["Enums"]["team_format"]
          p_max_elo?: number
          p_min_elo?: number
          p_search?: string
          p_zone?: string
        }
        Returns: {
          activity: string
          category: Database["public"]["Enums"]["team_category"]
          elo_rating: number
          fair_play_score: number
          in_ranking: boolean
          matches_played: number
          preferred_format: Database["public"]["Enums"]["team_format"]
          season_draws: number
          season_losses: number
          season_wins: number
          shield_url: string
          team_id: string
          team_name: string
          zone: string
        }[]
      }
      send_challenge: {
        Args: {
          p_from_team_id: string
          p_match_type: string
          p_to_team_id: string
        }
        Returns: Json
      }
      send_push_dispatch: { Args: { p_record: Json }; Returns: number }
      service_instagram_insights_upsert: {
        Args: { p_account_id: string; p_day: string; p_metrics: Json }
        Returns: undefined
      }
      service_instagram_media_upsert: {
        Args: { p_account_id: string; p_captured_at: string; p_items: Json }
        Returns: undefined
      }
      service_snapshot_upsert: {
        Args: {
          p_account_id: string
          p_captured_at: string
          p_engagements?: number
          p_followers?: number
          p_following?: number
          p_posts?: number
          p_profile_views?: number
          p_raw?: Json
          p_reach?: number
          p_views?: number
        }
        Returns: undefined
      }
      set_ambassador_own_team: { Args: { p_team_id: string }; Returns: string }
      set_ambassador_payout_alias: {
        Args: { p_alias: string }
        Returns: string
      }
      set_auto_sanction_matches: {
        Args: { p_matches: number; p_sanction_id: string }
        Returns: undefined
      }
      set_division_tiebreak: {
        Args: { p_division_id: string; p_team_ids: string[] }
        Returns: undefined
      }
      set_entry_group: {
        Args: { p_entry_id: string; p_group_label: string }
        Returns: undefined
      }
      set_referral: {
        Args: {
          p_referred_by_username: string
          p_utm_campaign?: string
          p_utm_medium?: string
          p_utm_source?: string
        }
        Returns: undefined
      }
      set_team_ambassador: {
        Args: { p_team_id: string; p_username: string }
        Returns: string
      }
      set_tournament_follow: {
        Args: { p_follow: boolean; p_tournament_id: string }
        Returns: undefined
      }
      set_tournament_live_score: {
        Args: { p_goals_a: number; p_goals_b: number; p_match_id: string }
        Returns: undefined
      }
      set_tournament_player_document: {
        Args: { p_document: string; p_player_id: string }
        Returns: undefined
      }
      set_tournament_status: {
        Args: {
          p_status: Database["public"]["Enums"]["tournament_status"]
          p_tournament_id: string
        }
        Returns: undefined
      }
      short_player_name: { Args: { p_name: string }; Returns: string }
      social_snapshot_upsert: {
        Args: {
          p_account_id: string
          p_captured_at: string
          p_engagements?: number
          p_followers?: number
          p_following?: number
          p_posts?: number
          p_profile_views?: number
          p_reach?: number
          p_source?: string
          p_views?: number
        }
        Returns: undefined
      }
      start_tournament_match_live: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      storage_avatars_object_url: { Args: never; Returns: string }
      storage_shields_object_url: { Args: never; Returns: string }
      submit_content_report: {
        Args: {
          p_entity_id: string
          p_entity_type: Database["public"]["Enums"]["report_entity_type"]
          p_reason: string
        }
        Returns: string
      }
      submit_dispute_vote: {
        Args: { p_match_id: string; p_voted_team_id: string }
        Returns: undefined
      }
      submit_team_checkin: {
        Args: {
          p_lat?: number
          p_lng?: number
          p_match_id: string
          p_players: Json
          p_team_id: string
        }
        Returns: Json
      }
      submit_tournament_result: {
        Args: {
          p_events?: Json
          p_goals_a: number
          p_goals_b: number
          p_match_id: string
          p_penalties_a?: number
          p_penalties_b?: number
          p_wo?: string
        }
        Returns: undefined
      }
      sweep_ambassador_rewards: { Args: never; Returns: number }
      sweep_disputed_matches: { Args: never; Returns: Json }
      sweep_orphan_avatars: {
        Args: { p_dry_run?: boolean; p_limit?: number }
        Returns: {
          bytes: number
          objeto: string
          subido_at: string
        }[]
      }
      sweep_orphan_shields: {
        Args: { p_dry_run?: boolean; p_limit?: number }
        Returns: {
          bytes: number
          objeto: string
          subido_at: string
        }[]
      }
      sweep_orphan_wo_evidences: {
        Args: { p_dry_run?: boolean; p_limit?: number }
        Returns: {
          objeto: string
          request_id: number
          subido_at: string
        }[]
      }
      sweep_stale_matches: { Args: never; Returns: Json }
      sync_entry_roster: { Args: { p_entry_id: string }; Returns: undefined }
      sync_player_auto_sanctions: {
        Args: { p_division_id: string; p_player_id: string }
        Returns: undefined
      }
      team_activity_band: { Args: { p_last: string }; Returns: string }
      team_captain_ids: { Args: { p_team_id: string }; Returns: string[] }
      team_leaders_last_active: {
        Args: never
        Returns: {
          last_active: string
          team_id: string
        }[]
      }
      teams_looking_for_players: {
        Args: { p_limit?: number; p_zone: string }
        Returns: {
          category: string
          elo_rating: number
          id: string
          members: number
          missing: number
          name: string
          preferred_format: string
          shield_url: string
          zone: string
        }[]
      }
      tournament_audience: {
        Args: {
          p_division_id?: string
          p_team_ids?: string[]
          p_tournament_id: string
        }
        Returns: string[]
      }
      tournament_checkin: {
        Args: {
          p_lat: number
          p_lng: number
          p_match_id: string
          p_team_id: string
        }
        Returns: undefined
      }
      tournament_claim_code: { Args: never; Returns: string }
      tournament_follower_ids: {
        Args: { p_tournament_id: string }
        Returns: string[]
      }
      tournament_join_code: { Args: never; Returns: string }
      tournament_local_time: {
        Args: { p_date: string; p_time: string }
        Returns: string
      }
      tournament_manager_ids: {
        Args: { p_tournament_id: string }
        Returns: string[]
      }
      tournament_match_moment: {
        Args: { p_m: Database["public"]["Tables"]["matches"]["Row"] }
        Returns: string
      }
      tournament_player_has_history: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      tournament_role: {
        Args: { p_tournament_id: string }
        Returns: Database["public"]["Enums"]["tournament_staff_role"]
      }
      tournament_team_counters: {
        Args: {
          p_format: Database["public"]["Enums"]["team_format"]
          p_team_id: string
        }
        Returns: number[]
      }
      transfer_captaincy_and_leave: {
        Args: { p_team_id: string; p_to_profile_id: string }
        Returns: Json
      }
      transfer_to_team: {
        Args: { p_from_team_id?: string; p_to_team_id: string }
        Returns: Json
      }
      transition_season: {
        Args: { p_ends_at: string; p_new_name: string; p_starts_at: string }
        Returns: string
      }
      unblock_user: {
        Args: { p_blocked_profile_id: string }
        Returns: undefined
      }
      uncoordinated_match_nudges: {
        Args: never
        Returns: {
          match_id: string
          profile_id: string
          propuesta: string
          ref_id: string
          rival: string
          stage: string
          vencida: boolean
        }[]
      }
      update_bracket_options: {
        Args: {
          p_split_after_round?: number
          p_stage_id: string
          p_third_place: boolean
        }
        Returns: undefined
      }
      update_instagram_token: {
        Args: {
          p_access_token: string
          p_account_id: string
          p_expires_in_seconds: number
        }
        Returns: undefined
      }
      update_tournament: {
        Args: { p_patch: Json; p_tournament_id: string }
        Returns: undefined
      }
      update_tournament_match: {
        Args: {
          p_match_id: string
          p_match_type: Database["public"]["Enums"]["match_type"]
          p_scheduled_at: string
          p_venue_id: string
        }
        Returns: undefined
      }
      update_tournament_player: {
        Args: {
          p_display_name: string
          p_player_id: string
          p_shirt_number: number
        }
        Returns: undefined
      }
      update_tournament_stage: {
        Args: {
          p_group_count: number
          p_legs: number
          p_qualify_per_group?: number
          p_stage_id: string
        }
        Returns: undefined
      }
      update_tournament_team: {
        Args: { p_entry_id: string; p_name: string; p_shield_url: string }
        Returns: undefined
      }
      upsert_ambassador: {
        Args: {
          p_accept_terms: boolean
          p_confirm_adult: boolean
          p_instagram: string
          p_show_in_ranking: boolean
        }
        Returns: string
      }
      upsert_tournament_division: {
        Args: { p_division: Json; p_template?: string; p_tournament_id: string }
        Returns: string
      }
      valid_tournament_shield: { Args: { p_path: string }; Returns: boolean }
      venue_request_lock_pending: {
        Args: { p_id: string; p_kind: string }
        Returns: {
          created_at: string
          formats: Database["public"]["Enums"]["team_format"][]
          id: string
          kind: string
          lat: number | null
          lng: number | null
          location_source: string | null
          maps_url: string | null
          name: string
          notes: string | null
          profile_id: string
          province: string | null
          reject_reason: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          venue_id: string | null
          zone_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "venue_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      venue_request_notify: {
        Args: {
          p_body: string
          p_req: Database["public"]["Tables"]["venue_requests"]["Row"]
          p_status: string
          p_title: string
        }
        Returns: undefined
      }
      venue_request_require_admin: { Args: never; Returns: string }
      verify_instagram_sync_secret: {
        Args: { p_candidate: string }
        Returns: boolean
      }
      verify_push_webhook_secret: {
        Args: { p_candidate: string }
        Returns: boolean
      }
      withdraw_tournament_entry: {
        Args: {
          p_entry_id: string
          p_mode?: string
          p_reason?: string
          p_replacement_entry_id?: string
        }
        Returns: undefined
      }
      zone_centroids: {
        Args: never
        Returns: {
          lat: number
          lng: number
          zone_name: string
        }[]
      }
    }
    Enums: {
      challenge_status: "ENVIADA" | "ACEPTADA" | "RECHAZADA" | "CANCELADA"
      conversation_type: "MATCH_CHAT" | "MARKET_DM"
      join_request_status: "PENDIENTE" | "ACEPTADA" | "RECHAZADA"
      lineup_role: "TITULAR" | "SUPLENTE"
      market_post_type: "BUSCA_EQUIPO" | "BUSCA_PARTIDO"
      match_status:
        | "PENDIENTE"
        | "CONFIRMADO"
        | "EN_VIVO"
        | "FINALIZADO"
        | "EN_DISPUTA"
        | "WO_A"
        | "WO_B"
        | "CANCELADO"
      match_type: "RANKING" | "AMISTOSO"
      notification_type:
        | "SOLICITUD_UNION_EQUIPO"
        | "SOLICITUD_UNION_ACEPTADA"
        | "SOLICITUD_UNION_RECHAZADA"
        | "DESAFIO_RECIBIDO"
        | "DESAFIO_ACEPTADO"
        | "DESAFIO_RECHAZADO"
        | "PARTIDO_CONFIRMADO"
        | "PARTIDO_CANCELADO"
        | "PARTIDO_FINALIZADO"
        | "RESULTADO_EN_DISPUTA"
        | "RECORDATORIO_PARTIDO_24H"
        | "WO_RECLAMADO"
        | "MENSAJE_NUEVO"
        | "ROL_ACTUALIZADO"
        | "EXPULSADO_EQUIPO"
        | "CANCELACION_SOLICITADA"
        | "CANCELACION_RECHAZADA"
        | "POSTULACION_RECIBIDA"
        | "POSTULACION_RESPONDIDA"
        | "TEMPORADA_VENCIDA"
        | "TEMPORADA_INICIADA"
        | "WO_APROBADO"
        | "WO_RECHAZADO"
        | "WO_AUTOMATICO"
        | "DISPUTA_RESUELTA"
        | "DENUNCIA_NUEVA"
        | "ANUNCIO"
        | "PROPUESTA_PARTIDO"
        | "MENSAJE_PARTIDO"
      player_position:
        | "CUALQUIERA"
        | "ARQUERO"
        | "DEFENSOR"
        | "MEDIOCAMPISTA"
        | "DELANTERO"
      proposal_status: "PENDIENTE" | "ACEPTADA" | "RECHAZADA"
      report_entity_type:
        | "USER"
        | "MATCH"
        | "MESSAGE"
        | "MARKET_TEAM_POST"
        | "MARKET_PLAYER_POST"
        | "TEAM"
        | "TOURNAMENT"
        | "TOURNAMENT_PLAYER"
      report_status: "PENDING" | "REVIEWED" | "DISMISSED" | "ACTIONED"
      result_status: "PENDIENTE" | "CARGADO" | "CONFIRMADO" | "EN_DISPUTA"
      stint_leave_reason:
        | "ABANDONO"
        | "EXPULSADO"
        | "TRANSFERENCIA"
        | "EQUIPO_DISUELTO"
      team_category: "HOMBRES" | "MUJERES" | "MIXTO"
      team_format:
        | "FUTBOL_5"
        | "FUTBOL_6"
        | "FUTBOL_7"
        | "FUTBOL_8"
        | "FUTBOL_9"
        | "FUTBOL_11"
      team_role: "CAPITAN" | "SUBCAPITAN" | "JUGADOR" | "DIRECTOR_TECNICO"
      tournament_entry_status:
        | "SOLICITADO"
        | "INVITADO"
        | "ACEPTADO"
        | "RECHAZADO"
        | "RETIRADO"
        | "REEMPLAZADO"
      tournament_event_kind: "JUGO" | "GOL" | "AMARILLA" | "ROJA" | "MVP"
      tournament_staff_role: "ORGANIZADOR" | "ADMINISTRADOR" | "ARBITRO"
      tournament_stage_kind: "LIGA" | "LLAVE"
      tournament_status:
        | "BORRADOR"
        | "INSCRIPCION"
        | "EN_CURSO"
        | "FINALIZADO"
        | "CANCELADO"
      wo_status: "PENDIENTE_REVISION" | "APROBADO" | "RECHAZADO"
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
    Enums: {
      challenge_status: ["ENVIADA", "ACEPTADA", "RECHAZADA", "CANCELADA"],
      conversation_type: ["MATCH_CHAT", "MARKET_DM"],
      join_request_status: ["PENDIENTE", "ACEPTADA", "RECHAZADA"],
      lineup_role: ["TITULAR", "SUPLENTE"],
      market_post_type: ["BUSCA_EQUIPO", "BUSCA_PARTIDO"],
      match_status: [
        "PENDIENTE",
        "CONFIRMADO",
        "EN_VIVO",
        "FINALIZADO",
        "EN_DISPUTA",
        "WO_A",
        "WO_B",
        "CANCELADO",
      ],
      match_type: ["RANKING", "AMISTOSO"],
      notification_type: [
        "SOLICITUD_UNION_EQUIPO",
        "SOLICITUD_UNION_ACEPTADA",
        "SOLICITUD_UNION_RECHAZADA",
        "DESAFIO_RECIBIDO",
        "DESAFIO_ACEPTADO",
        "DESAFIO_RECHAZADO",
        "PARTIDO_CONFIRMADO",
        "PARTIDO_CANCELADO",
        "PARTIDO_FINALIZADO",
        "RESULTADO_EN_DISPUTA",
        "RECORDATORIO_PARTIDO_24H",
        "WO_RECLAMADO",
        "MENSAJE_NUEVO",
        "ROL_ACTUALIZADO",
        "EXPULSADO_EQUIPO",
        "CANCELACION_SOLICITADA",
        "CANCELACION_RECHAZADA",
        "POSTULACION_RECIBIDA",
        "POSTULACION_RESPONDIDA",
        "TEMPORADA_VENCIDA",
        "TEMPORADA_INICIADA",
        "WO_APROBADO",
        "WO_RECHAZADO",
        "WO_AUTOMATICO",
        "DISPUTA_RESUELTA",
        "DENUNCIA_NUEVA",
        "ANUNCIO",
        "PROPUESTA_PARTIDO",
        "MENSAJE_PARTIDO",
      ],
      player_position: [
        "CUALQUIERA",
        "ARQUERO",
        "DEFENSOR",
        "MEDIOCAMPISTA",
        "DELANTERO",
      ],
      proposal_status: ["PENDIENTE", "ACEPTADA", "RECHAZADA"],
      report_entity_type: [
        "USER",
        "MATCH",
        "MESSAGE",
        "MARKET_TEAM_POST",
        "MARKET_PLAYER_POST",
        "TEAM",
        "TOURNAMENT",
        "TOURNAMENT_PLAYER",
      ],
      report_status: ["PENDING", "REVIEWED", "DISMISSED", "ACTIONED"],
      result_status: ["PENDIENTE", "CARGADO", "CONFIRMADO", "EN_DISPUTA"],
      stint_leave_reason: [
        "ABANDONO",
        "EXPULSADO",
        "TRANSFERENCIA",
        "EQUIPO_DISUELTO",
      ],
      team_category: ["HOMBRES", "MUJERES", "MIXTO"],
      team_format: [
        "FUTBOL_5",
        "FUTBOL_6",
        "FUTBOL_7",
        "FUTBOL_8",
        "FUTBOL_9",
        "FUTBOL_11",
      ],
      team_role: ["CAPITAN", "SUBCAPITAN", "JUGADOR", "DIRECTOR_TECNICO"],
      tournament_entry_status: [
        "SOLICITADO",
        "INVITADO",
        "ACEPTADO",
        "RECHAZADO",
        "RETIRADO",
        "REEMPLAZADO",
      ],
      tournament_event_kind: ["JUGO", "GOL", "AMARILLA", "ROJA", "MVP"],
      tournament_staff_role: ["ORGANIZADOR", "ADMINISTRADOR", "ARBITRO"],
      tournament_stage_kind: ["LIGA", "LLAVE"],
      tournament_status: [
        "BORRADOR",
        "INSCRIPCION",
        "EN_CURSO",
        "FINALIZADO",
        "CANCELADO",
      ],
      wo_status: ["PENDIENTE_REVISION", "APROBADO", "RECHAZADO"],
    },
  },
} as const

