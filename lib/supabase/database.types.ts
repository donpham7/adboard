
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "audit_events": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_kind": Database["public"]['Enums']["actor_kind"],"after": Json | null,"before": Json | null,"flag_id": string | null,"id": number,"metadata": Json | null,"occurred_at": string,"submission_id": string | null,"version_id": string | null,"workspace_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_kind": Database["public"]['Enums']["actor_kind"],"after"?: Json | null,"before"?: Json | null,"flag_id"?: string | null,"id"?: never,"metadata"?: Json | null,"occurred_at"?: string,"submission_id"?: string | null,"version_id"?: string | null,"workspace_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_kind"?: Database["public"]['Enums']["actor_kind"],"after"?: Json | null,"before"?: Json | null,"flag_id"?: string | null,"id"?: never,"metadata"?: Json | null,"occurred_at"?: string,"submission_id"?: string | null,"version_id"?: string | null,"workspace_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"check_runs": {
                  Row: {
                    "attempt": number,"created_at": string,"draft_result": Json | null,"error": string | null,"finished_at": string | null,"id": string,"model": string | null,"prompt_version": string | null,"rules_snapshot": Json | null,"scope": Database["public"]['Enums']["check_scope"],"stage": Database["public"]['Enums']["check_stage"],"started_at": string | null,"status": Database["public"]['Enums']["check_status"],"submission_id": string,"version_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt"?: number,"created_at"?: string,"draft_result"?: Json | null,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"model"?: string | null,"prompt_version"?: string | null,"rules_snapshot"?: Json | null,"scope": Database["public"]['Enums']["check_scope"],"stage": Database["public"]['Enums']["check_stage"],"started_at"?: string | null,"status"?: Database["public"]['Enums']["check_status"],"submission_id": string,"version_id"?: string | null
                  }
                  Update: {
                    "attempt"?: number,"created_at"?: string,"draft_result"?: Json | null,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"model"?: string | null,"prompt_version"?: string | null,"rules_snapshot"?: Json | null,"scope"?: Database["public"]['Enums']["check_scope"],"stage"?: Database["public"]['Enums']["check_stage"],"started_at"?: string | null,"status"?: Database["public"]['Enums']["check_status"],"submission_id"?: string,"version_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "check_runs_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "check_runs_version_id_submission_id_fkey"
      columns: ["version_id","submission_id"]
isOneToOne: false
      referencedRelation: "submission_versions"
      referencedColumns: ["id","submission_id"]
    }
                  ]
                },"flag_comments": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"edited_at": string | null,"flag_id": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"body": string,"created_at"?: string,"edited_at"?: string | null,"flag_id": string,"id"?: string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"edited_at"?: string | null,"flag_id"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "flag_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "flag_comments_flag_id_fkey"
      columns: ["flag_id"]
isOneToOne: false
      referencedRelation: "flags"
      referencedColumns: ["id"]
    }
                  ]
                },"flag_occurrences": {
                  Row: {
                    "flag_id": string,"location": Json | null,"match_kind": Database["public"]['Enums']["match_kind"],"quoted_text": string | null,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "flag_id": string,"location"?: Json | null,"match_kind": Database["public"]['Enums']["match_kind"],"quoted_text"?: string | null,"version_id": string
                  }
                  Update: {
                    "flag_id"?: string,"location"?: Json | null,"match_kind"?: Database["public"]['Enums']["match_kind"],"quoted_text"?: string | null,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "flag_occurrences_flag_id_fkey"
      columns: ["flag_id"]
isOneToOne: false
      referencedRelation: "flags"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "flag_occurrences_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "submission_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"flags": {
                  Row: {
                    "created_at": string,"created_by": string | null,"dismiss_reason": string | null,"explanation": string,"id": string,"reviewed_at": string | null,"reviewed_by": string | null,"rule_id": string,"source": Database["public"]['Enums']["flag_source"],"status": Database["public"]['Enums']["flag_status"],"submission_id": string,"suggested_fix": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"dismiss_reason"?: string | null,"explanation": string,"id"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"rule_id": string,"source": Database["public"]['Enums']["flag_source"],"status"?: Database["public"]['Enums']["flag_status"],"submission_id": string,"suggested_fix"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"dismiss_reason"?: string | null,"explanation"?: string,"id"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"rule_id"?: string,"source"?: Database["public"]['Enums']["flag_source"],"status"?: Database["public"]['Enums']["flag_status"],"submission_id"?: string,"suggested_fix"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "flags_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "flags_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "flags_rule_fk"
      columns: ["rule_id"]
isOneToOne: false
      referencedRelation: "rules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "flags_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"folders": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"name": string,"parent_id": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"parent_id"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"parent_id"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "folders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "folders_parent_id_workspace_id_fkey"
      columns: ["parent_id","workspace_id"]
isOneToOne: false
      referencedRelation: "folders"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "folders_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"id": string,"invited_by": string,"role": Database["public"]['Enums']["user_role"],"status": Database["public"]['Enums']["invitation_status"],"workspace_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"id"?: string,"invited_by": string,"role": Database["public"]['Enums']["user_role"],"status"?: Database["public"]['Enums']["invitation_status"],"workspace_id"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"id"?: string,"invited_by"?: string,"role"?: Database["public"]['Enums']["user_role"],"status"?: Database["public"]['Enums']["invitation_status"],"workspace_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"flag_id": string | null,"id": string,"payload": NonNullable<Json>,"read_at": string | null,"submission_id": string | null,"type": Database["public"]['Enums']["notification_type"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"flag_id"?: string | null,"id"?: string,"payload"?: NonNullable<Json>,"read_at"?: string | null,"submission_id"?: string | null,"type": Database["public"]['Enums']["notification_type"],"user_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"flag_id"?: string | null,"id"?: string,"payload"?: NonNullable<Json>,"read_at"?: string | null,"submission_id"?: string | null,"type"?: Database["public"]['Enums']["notification_type"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_flag_id_fkey"
      columns: ["flag_id"]
isOneToOne: false
      referencedRelation: "flags"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"product_terms": {
                  Row: {
                    "product": Database["public"]['Enums']["product"],"terms": NonNullable<Json>,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "product": Database["public"]['Enums']["product"],"terms": NonNullable<Json>,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "product"?: Database["public"]['Enums']["product"],"terms"?: NonNullable<Json>,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_terms_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string | null,"id": string,"role": Database["public"]['Enums']["user_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name"?: string | null,"id": string,"role": Database["public"]['Enums']["user_role"]
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string | null,"id"?: string,"role"?: Database["public"]['Enums']["user_role"]
                  }
                  Relationships: [
                    
                  ]
                },"review_decisions": {
                  Row: {
                    "decided_at": string,"decided_by": string,"decision": Database["public"]['Enums']["review_decision"],"id": string,"note": string | null,"submission_id": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "decided_at"?: string,"decided_by": string,"decision": Database["public"]['Enums']["review_decision"],"id"?: string,"note"?: string | null,"submission_id": string,"version_id": string
                  }
                  Update: {
                    "decided_at"?: string,"decided_by"?: string,"decision"?: Database["public"]['Enums']["review_decision"],"id"?: string,"note"?: string | null,"submission_id"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "review_decisions_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "review_decisions_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "review_decisions_version_id_submission_id_fkey"
      columns: ["version_id","submission_id"]
isOneToOne: false
      referencedRelation: "submission_versions"
      referencedColumns: ["id","submission_id"]
    }
                  ]
                },"rules": {
                  Row: {
                    "active": boolean,"channels": (Database["public"]['Enums']["channel"])[],"citation": string | null,"content_types": (Database["public"]['Enums']["content_type"])[],"created_at": string,"description": string,"id": string,"kind": Database["public"]['Enums']["rule_kind"],"params": NonNullable<Json>,"products": (Database["public"]['Enums']["product"])[],"regulation": string,"severity": Database["public"]['Enums']["rule_severity"],"source_flag_ids": (string)[],"suggested_fix": string | null,"title": string,"updated_at": string,"updated_by": string | null,"workspace_kinds": (Database["public"]['Enums']["workspace_kind"])[]
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"channels"?: (Database["public"]['Enums']["channel"])[],"citation"?: string | null,"content_types"?: (Database["public"]['Enums']["content_type"])[],"created_at"?: string,"description": string,"id": string,"kind": Database["public"]['Enums']["rule_kind"],"params"?: NonNullable<Json>,"products"?: (Database["public"]['Enums']["product"])[],"regulation": string,"severity": Database["public"]['Enums']["rule_severity"],"source_flag_ids"?: (string)[],"suggested_fix"?: string | null,"title": string,"updated_at"?: string,"updated_by"?: string | null,"workspace_kinds"?: (Database["public"]['Enums']["workspace_kind"])[]
                  }
                  Update: {
                    "active"?: boolean,"channels"?: (Database["public"]['Enums']["channel"])[],"citation"?: string | null,"content_types"?: (Database["public"]['Enums']["content_type"])[],"created_at"?: string,"description"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["rule_kind"],"params"?: NonNullable<Json>,"products"?: (Database["public"]['Enums']["product"])[],"regulation"?: string,"severity"?: Database["public"]['Enums']["rule_severity"],"source_flag_ids"?: (string)[],"suggested_fix"?: string | null,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"workspace_kinds"?: (Database["public"]['Enums']["workspace_kind"])[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "rules_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"submission_drafts": {
                  Row: {
                    "email_html": string | null,"email_subject": string | null,"file_mime": string | null,"file_name": string | null,"file_path": string | null,"file_size": number | null,"rich_text": Json | null,"source_url": string | null,"submission_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "email_html"?: string | null,"email_subject"?: string | null,"file_mime"?: string | null,"file_name"?: string | null,"file_path"?: string | null,"file_size"?: number | null,"rich_text"?: Json | null,"source_url"?: string | null,"submission_id": string,"updated_at"?: string
                  }
                  Update: {
                    "email_html"?: string | null,"email_subject"?: string | null,"file_mime"?: string | null,"file_name"?: string | null,"file_path"?: string | null,"file_size"?: number | null,"rich_text"?: Json | null,"source_url"?: string | null,"submission_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "submission_drafts_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: true
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"submission_versions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"email_html": string | null,"email_subject": string | null,"extracted_text": string | null,"file_mime": string | null,"file_name": string | null,"file_path": string | null,"file_size": number | null,"id": string,"position_map": Json | null,"rich_text": Json | null,"source_url": string | null,"submission_id": string,"submit_note": string | null,"version_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"email_html"?: string | null,"email_subject"?: string | null,"extracted_text"?: string | null,"file_mime"?: string | null,"file_name"?: string | null,"file_path"?: string | null,"file_size"?: number | null,"id"?: string,"position_map"?: Json | null,"rich_text"?: Json | null,"source_url"?: string | null,"submission_id": string,"submit_note"?: string | null,"version_number": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"email_html"?: string | null,"email_subject"?: string | null,"extracted_text"?: string | null,"file_mime"?: string | null,"file_name"?: string | null,"file_path"?: string | null,"file_size"?: number | null,"id"?: string,"position_map"?: Json | null,"rich_text"?: Json | null,"source_url"?: string | null,"submission_id"?: string,"submit_note"?: string | null,"version_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "submission_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submission_versions_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"submissions": {
                  Row: {
                    "approved_version_id": string | null,"assignee_id": string | null,"channel": Database["public"]['Enums']["channel"],"content_type": Database["public"]['Enums']["content_type"],"created_at": string,"current_version_id": string | null,"folder_id": string | null,"id": string,"product": Database["public"]['Enums']["product"],"risk_score": number | null,"status": Database["public"]['Enums']["submission_status"],"submitted_by": string,"title": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_version_id"?: string | null,"assignee_id"?: string | null,"channel": Database["public"]['Enums']["channel"],"content_type": Database["public"]['Enums']["content_type"],"created_at"?: string,"current_version_id"?: string | null,"folder_id"?: string | null,"id"?: string,"product": Database["public"]['Enums']["product"],"risk_score"?: number | null,"status"?: Database["public"]['Enums']["submission_status"],"submitted_by": string,"title": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "approved_version_id"?: string | null,"assignee_id"?: string | null,"channel"?: Database["public"]['Enums']["channel"],"content_type"?: Database["public"]['Enums']["content_type"],"created_at"?: string,"current_version_id"?: string | null,"folder_id"?: string | null,"id"?: string,"product"?: Database["public"]['Enums']["product"],"risk_score"?: number | null,"status"?: Database["public"]['Enums']["submission_status"],"submitted_by"?: string,"title"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "submissions_approved_version_fk"
      columns: ["approved_version_id","id"]
isOneToOne: false
      referencedRelation: "submission_versions"
      referencedColumns: ["id","submission_id"]
    },{
      foreignKeyName: "submissions_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_current_version_fk"
      columns: ["current_version_id","id"]
isOneToOne: false
      referencedRelation: "submission_versions"
      referencedColumns: ["id","submission_id"]
    },{
      foreignKeyName: "submissions_folder_id_workspace_id_fkey"
      columns: ["folder_id","workspace_id"]
isOneToOne: false
      referencedRelation: "folders"
      referencedColumns: ["id","workspace_id"]
    },{
      foreignKeyName: "submissions_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"workspace_members": {
                  Row: {
                    "added_by": string | null,"created_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"created_at"?: string,"user_id": string,"workspace_id": string
                  }
                  Update: {
                    "added_by"?: string | null,"created_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workspace_members_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workspace_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workspace_members_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"workspaces": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"kind": Database["public"]['Enums']["workspace_kind"],"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["workspace_kind"],"name": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["workspace_kind"],"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workspaces_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "compute_risk_score":
{ Args: { "p_high": number,"p_is_affiliate": boolean,"p_low": number,"p_medium": number }; Returns: number
                           },
"refresh_risk_score":
{ Args: { "p_submission_id": string }; Returns: number
                           },
"start_next_review":
{ Args: { "p_skip"?: (string)[] }; Returns: string
                           },
"submit_draft":
{ Args: { "p_note"?: string,"p_submission_id": string }; Returns: string
                           }
          }
          Enums: {
            "actor_kind": "user"|"system","channel": "web"|"social"|"email"|"sms"|"display_ad"|"search_ad"|"video"|"print"|"other","check_scope": "draft"|"version","check_stage": "rules"|"ai","check_status": "pending"|"running"|"done"|"failed","content_type": "url"|"rich_text"|"email"|"pdf"|"image","flag_source": "rule"|"ai"|"manual","flag_status": "open"|"confirmed"|"dismissed"|"resolved"|"outdated","invitation_status": "pending"|"accepted"|"revoked"|"expired","match_kind": "new"|"carried","notification_type": "assigned"|"changes_requested"|"approved"|"rejected"|"comment"|"invited","product": "personal_loan"|"credit_card"|"mortgage_prequal","review_decision": "approved"|"changes_requested"|"rejected","rule_kind": "banned_phrase"|"required_phrase"|"trigger_companion"|"product_terms"|"ai"|"manual","rule_severity": "high"|"medium"|"low","submission_status": "draft"|"in_review"|"changes_requested"|"approved"|"rejected"|"withdrawn","user_role": "compliance_reviewer"|"compliance_manager"|"marketer"|"affiliate_manager"|"affiliate_user","workspace_kind": "internal"|"affiliate"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "actor_kind": ["user", "system"],"channel": ["web", "social", "email", "sms", "display_ad", "search_ad", "video", "print", "other"],"check_scope": ["draft", "version"],"check_stage": ["rules", "ai"],"check_status": ["pending", "running", "done", "failed"],"content_type": ["url", "rich_text", "email", "pdf", "image"],"flag_source": ["rule", "ai", "manual"],"flag_status": ["open", "confirmed", "dismissed", "resolved", "outdated"],"invitation_status": ["pending", "accepted", "revoked", "expired"],"match_kind": ["new", "carried"],"notification_type": ["assigned", "changes_requested", "approved", "rejected", "comment", "invited"],"product": ["personal_loan", "credit_card", "mortgage_prequal"],"review_decision": ["approved", "changes_requested", "rejected"],"rule_kind": ["banned_phrase", "required_phrase", "trigger_companion", "product_terms", "ai", "manual"],"rule_severity": ["high", "medium", "low"],"submission_status": ["draft", "in_review", "changes_requested", "approved", "rejected", "withdrawn"],"user_role": ["compliance_reviewer", "compliance_manager", "marketer", "affiliate_manager", "affiliate_user"],"workspace_kind": ["internal", "affiliate"]
          }
        }
} as const
