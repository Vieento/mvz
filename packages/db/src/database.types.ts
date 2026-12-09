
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
            "administrations": {
                  Row: {
                    "done_at": string | null,"done_by": string | null,"hospitalization_id": string,"id": string,"note": string | null,"order_id": string,"scheduled_at": string,"status": Database["public"]['Enums']["admin_status"],"unscheduled": boolean,"value": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "done_at"?: string | null,"done_by"?: string | null,"hospitalization_id": string,"id"?: string,"note"?: string | null,"order_id": string,"scheduled_at": string,"status"?: Database["public"]['Enums']["admin_status"],"unscheduled"?: boolean,"value"?: number | null
                  }
                  Update: {
                    "done_at"?: string | null,"done_by"?: string | null,"hospitalization_id"?: string,"id"?: string,"note"?: string | null,"order_id"?: string,"scheduled_at"?: string,"status"?: Database["public"]['Enums']["admin_status"],"unscheduled"?: boolean,"value"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "administrations_done_by_fkey"
      columns: ["done_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "administrations_hospitalization_id_fkey"
      columns: ["hospitalization_id"]
isOneToOne: false
      referencedRelation: "hospitalizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "administrations_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "treatment_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_staff": string | null,"at": string,"auth_user": string | null,"id": number,"new_data": Json | null,"old_data": Json | null,"row_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_staff"?: string | null,"at"?: string,"auth_user"?: string | null,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"row_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_staff"?: string | null,"at"?: string,"auth_user"?: string | null,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"row_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"catalog_cages": {
                  Row: {
                    "active": boolean,"area": string | null,"id": string,"name": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"area"?: string | null,"id"?: string,"name": string,"sort"?: number
                  }
                  Update: {
                    "active"?: boolean,"area"?: string | null,"id"?: string,"name"?: string,"sort"?: number
                  }
                  Relationships: [
                    
                  ]
                },"catalog_medications": {
                  Row: {
                    "active": boolean,"concentration_mg_ml": number | null,"created_at": string,"default_route": string | null,"default_unit": string | null,"id": string,"max_mg_kg": number | null,"min_mg_kg": number | null,"name": string,"notes": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"concentration_mg_ml"?: number | null,"created_at"?: string,"default_route"?: string | null,"default_unit"?: string | null,"id"?: string,"max_mg_kg"?: number | null,"min_mg_kg"?: number | null,"name": string,"notes"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"concentration_mg_ml"?: number | null,"created_at"?: string,"default_route"?: string | null,"default_unit"?: string | null,"id"?: string,"max_mg_kg"?: number | null,"min_mg_kg"?: number | null,"name"?: string,"notes"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"catalog_supplies": {
                  Row: {
                    "active": boolean,"id": string,"name": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"id"?: string,"name": string,"sort"?: number
                  }
                  Update: {
                    "active"?: boolean,"id"?: string,"name"?: string,"sort"?: number
                  }
                  Relationships: [
                    
                  ]
                },"consent_templates": {
                  Row: {
                    "active": boolean,"body": string,"created_at": string,"id": string,"kind": Database["public"]['Enums']["consent_kind"],"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"body": string,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["consent_kind"],"title": string
                  }
                  Update: {
                    "active"?: boolean,"body"?: string,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["consent_kind"],"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"consents": {
                  Row: {
                    "body": string,"id": string,"kind": Database["public"]['Enums']["consent_kind"],"owner_id": string,"patient_id": string | null,"signature_path": string | null,"signed_at": string,"signer_name": string,"staff_id": string | null,"title": string,"visit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"id"?: string,"kind": Database["public"]['Enums']["consent_kind"],"owner_id": string,"patient_id"?: string | null,"signature_path"?: string | null,"signed_at"?: string,"signer_name": string,"staff_id"?: string | null,"title": string,"visit_id"?: string | null
                  }
                  Update: {
                    "body"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["consent_kind"],"owner_id"?: string,"patient_id"?: string | null,"signature_path"?: string | null,"signed_at"?: string,"signer_name"?: string,"staff_id"?: string | null,"title"?: string,"visit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "consents_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "owners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consents_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consents_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consents_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"discharges": {
                  Row: {
                    "created_at": string,"created_by": string,"home_instructions": string | null,"id": string,"medications": string | null,"outcome": Database["public"]['Enums']["discharge_outcome"],"recheck_date": string | null,"summary": string | null,"visit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"home_instructions"?: string | null,"id"?: string,"medications"?: string | null,"outcome"?: Database["public"]['Enums']["discharge_outcome"],"recheck_date"?: string | null,"summary"?: string | null,"visit_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"home_instructions"?: string | null,"id"?: string,"medications"?: string | null,"outcome"?: Database["public"]['Enums']["discharge_outcome"],"recheck_date"?: string | null,"summary"?: string | null,"visit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "discharges_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discharges_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: true
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"followups": {
                  Row: {
                    "created_at": string,"done_at": string | null,"done_by": string | null,"due_date": string,"id": string,"kind": string,"patient_id": string,"reason": string | null,"result_note": string | null,"status": Database["public"]['Enums']["followup_status"],"visit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"done_at"?: string | null,"done_by"?: string | null,"due_date": string,"id"?: string,"kind"?: string,"patient_id": string,"reason"?: string | null,"result_note"?: string | null,"status"?: Database["public"]['Enums']["followup_status"],"visit_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"done_at"?: string | null,"done_by"?: string | null,"due_date"?: string,"id"?: string,"kind"?: string,"patient_id"?: string,"reason"?: string | null,"result_note"?: string | null,"status"?: Database["public"]['Enums']["followup_status"],"visit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "followups_done_by_fkey"
      columns: ["done_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "followups_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "followups_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"hospitalizations": {
                  Row: {
                    "admitted_at": string,"cage_id": string | null,"dx_presuntivo": string | null,"ended_at": string | null,"id": string,"mvz_id": string,"observations": string | null,"patient_id": string,"visit_id": string,"weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admitted_at"?: string,"cage_id"?: string | null,"dx_presuntivo"?: string | null,"ended_at"?: string | null,"id"?: string,"mvz_id": string,"observations"?: string | null,"patient_id": string,"visit_id": string,"weight_kg"?: number | null
                  }
                  Update: {
                    "admitted_at"?: string,"cage_id"?: string | null,"dx_presuntivo"?: string | null,"ended_at"?: string | null,"id"?: string,"mvz_id"?: string,"observations"?: string | null,"patient_id"?: string,"visit_id"?: string,"weight_kg"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "hospitalizations_cage_id_fkey"
      columns: ["cage_id"]
isOneToOne: false
      referencedRelation: "catalog_cages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hospitalizations_mvz_id_fkey"
      columns: ["mvz_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hospitalizations_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hospitalizations_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: true
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"owners": {
                  Row: {
                    "address": string | null,"created_at": string,"email": string | null,"full_name": string,"id": string,"phone": string,"phone_alt": string | null,"privacy_accepted_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"email"?: string | null,"full_name": string,"id"?: string,"phone": string,"phone_alt"?: string | null,"privacy_accepted_at"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"phone"?: string,"phone_alt"?: string | null,"privacy_accepted_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"patients": {
                  Row: {
                    "allergies": string | null,"birth_date": string | null,"breed": string | null,"color": string | null,"created_at": string,"deceased": boolean,"id": string,"microchip": string | null,"name": string,"neutered": boolean,"owner_id": string,"sex": string,"species": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allergies"?: string | null,"birth_date"?: string | null,"breed"?: string | null,"color"?: string | null,"created_at"?: string,"deceased"?: boolean,"id"?: string,"microchip"?: string | null,"name": string,"neutered"?: boolean,"owner_id": string,"sex": string,"species": string
                  }
                  Update: {
                    "allergies"?: string | null,"birth_date"?: string | null,"breed"?: string | null,"color"?: string | null,"created_at"?: string,"deceased"?: boolean,"id"?: string,"microchip"?: string | null,"name"?: string,"neutered"?: boolean,"owner_id"?: string,"sex"?: string,"species"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "patients_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "owners"
      referencedColumns: ["id"]
    }
                  ]
                },"soap_notes": {
                  Row: {
                    "assessment": string | null,"author_id": string,"created_at": string,"dx_definitivo": string | null,"dx_presuntivo": string | null,"id": string,"objective": string | null,"plan": string | null,"subjective": string | null,"visit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assessment"?: string | null,"author_id": string,"created_at"?: string,"dx_definitivo"?: string | null,"dx_presuntivo"?: string | null,"id"?: string,"objective"?: string | null,"plan"?: string | null,"subjective"?: string | null,"visit_id": string
                  }
                  Update: {
                    "assessment"?: string | null,"author_id"?: string,"created_at"?: string,"dx_definitivo"?: string | null,"dx_presuntivo"?: string | null,"id"?: string,"objective"?: string | null,"plan"?: string | null,"subjective"?: string | null,"visit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "soap_notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "soap_notes_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "active": boolean,"cedula": string | null,"created_at": string,"full_name": string,"has_pin": boolean,"id": string,"initials": string,"role": Database["public"]['Enums']["staff_role"],"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"cedula"?: string | null,"created_at"?: string,"full_name": string,"has_pin"?: boolean,"id"?: string,"initials": string,"role": Database["public"]['Enums']["staff_role"],"user_id"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"cedula"?: string | null,"created_at"?: string,"full_name"?: string,"has_pin"?: boolean,"id"?: string,"initials"?: string,"role"?: Database["public"]['Enums']["staff_role"],"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"staff_pins": {
                  Row: {
                    "failed": number,"locked_until": string | null,"pin_hash": string,"staff_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "failed"?: number,"locked_until"?: string | null,"pin_hash": string,"staff_id": string,"updated_at"?: string
                  }
                  Update: {
                    "failed"?: number,"locked_until"?: string | null,"pin_hash"?: string,"staff_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_pins_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: true
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"supplies_used": {
                  Row: {
                    "day": string,"hospitalization_id": string,"id": string,"quantity": number,"supply_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"hospitalization_id": string,"id"?: string,"quantity"?: number,"supply_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "day"?: string,"hospitalization_id"?: string,"id"?: string,"quantity"?: number,"supply_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplies_used_hospitalization_id_fkey"
      columns: ["hospitalization_id"]
isOneToOne: false
      referencedRelation: "hospitalizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplies_used_supply_id_fkey"
      columns: ["supply_id"]
isOneToOne: false
      referencedRelation: "catalog_supplies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplies_used_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"treatment_orders": {
                  Row: {
                    "concentration_mg_ml": number | null,"created_at": string,"created_by": string,"dose": number | null,"end_at": string | null,"first_at": string,"frequency": string,"hospitalization_id": string,"id": string,"kind": Database["public"]['Enums']["order_kind"],"medication_id": string | null,"name": string,"notes": string | null,"param": string | null,"route": string | null,"status": Database["public"]['Enums']["order_status"],"stop_reason": string | null,"stopped_at": string | null,"stopped_by": string | null,"unit": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "concentration_mg_ml"?: number | null,"created_at"?: string,"created_by": string,"dose"?: number | null,"end_at"?: string | null,"first_at": string,"frequency": string,"hospitalization_id": string,"id"?: string,"kind": Database["public"]['Enums']["order_kind"],"medication_id"?: string | null,"name": string,"notes"?: string | null,"param"?: string | null,"route"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"stop_reason"?: string | null,"stopped_at"?: string | null,"stopped_by"?: string | null,"unit"?: string | null
                  }
                  Update: {
                    "concentration_mg_ml"?: number | null,"created_at"?: string,"created_by"?: string,"dose"?: number | null,"end_at"?: string | null,"first_at"?: string,"frequency"?: string,"hospitalization_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["order_kind"],"medication_id"?: string | null,"name"?: string,"notes"?: string | null,"param"?: string | null,"route"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"stop_reason"?: string | null,"stopped_at"?: string | null,"stopped_by"?: string | null,"unit"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "treatment_orders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treatment_orders_hospitalization_id_fkey"
      columns: ["hospitalization_id"]
isOneToOne: false
      referencedRelation: "hospitalizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treatment_orders_medication_id_fkey"
      columns: ["medication_id"]
isOneToOne: false
      referencedRelation: "catalog_medications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treatment_orders_stopped_by_fkey"
      columns: ["stopped_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"triage": {
                  Row: {
                    "created_at": string,"dolor": number | null,"fc": number | null,"fr": number | null,"id": string,"level": Database["public"]['Enums']["triage_level"],"mucosas": string | null,"notes": string | null,"staff_id": string | null,"temp": number | null,"tllc": number | null,"visit_id": string,"weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dolor"?: number | null,"fc"?: number | null,"fr"?: number | null,"id"?: string,"level": Database["public"]['Enums']["triage_level"],"mucosas"?: string | null,"notes"?: string | null,"staff_id"?: string | null,"temp"?: number | null,"tllc"?: number | null,"visit_id": string,"weight_kg"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"dolor"?: number | null,"fc"?: number | null,"fr"?: number | null,"id"?: string,"level"?: Database["public"]['Enums']["triage_level"],"mucosas"?: string | null,"notes"?: string | null,"staff_id"?: string | null,"temp"?: number | null,"tllc"?: number | null,"visit_id"?: string,"weight_kg"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "triage_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "triage_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"visits": {
                  Row: {
                    "admitted_at": string | null,"arrived_at": string,"attending_mvz": string | null,"closed_at": string | null,"consult_at": string | null,"created_by": string | null,"id": string,"patient_id": string,"reason": string,"status": Database["public"]['Enums']["visit_status"],"triage_at": string | null,"triage_level": Database["public"]['Enums']["triage_level"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admitted_at"?: string | null,"arrived_at"?: string,"attending_mvz"?: string | null,"closed_at"?: string | null,"consult_at"?: string | null,"created_by"?: string | null,"id"?: string,"patient_id": string,"reason": string,"status"?: Database["public"]['Enums']["visit_status"],"triage_at"?: string | null,"triage_level"?: Database["public"]['Enums']["triage_level"] | null
                  }
                  Update: {
                    "admitted_at"?: string | null,"arrived_at"?: string,"attending_mvz"?: string | null,"closed_at"?: string | null,"consult_at"?: string | null,"created_by"?: string | null,"id"?: string,"patient_id"?: string,"reason"?: string,"status"?: Database["public"]['Enums']["visit_status"],"triage_at"?: string | null,"triage_level"?: Database["public"]['Enums']["triage_level"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "visits_attending_mvz_fkey"
      columns: ["attending_mvz"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visits_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visits_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "access_log":
{ Args: { "p_limit"?: number }; Returns: {
              "action": string,"at": string,"email": string,"ip": string,"staff_id": string
            }[]
                           },
"admit_patient":
{ Args: { "p_data": Json,"p_pin"?: string,"p_staff"?: string,"p_visit": string }; Returns: Json
                           },
"create_order":
{ Args: { "p_data": Json,"p_hospitalization": string,"p_pin"?: string,"p_staff"?: string }; Returns: Json
                           },
"discharge_patient":
{ Args: { "p_data": Json,"p_pin"?: string,"p_staff"?: string,"p_visit": string }; Returns: Json
                           },
"ensure_administrations":
{ Args: { "p_from": string,"p_hospitalization": string,"p_to": string }; Returns: Json
                           },
"fail":
{ Args: { "p_error": string }; Returns: Json
                           },
"frequency_interval":
{ Args: { "p_frequency": string }; Returns: string
                           },
"generate_administrations":
{ Args: { "p_from": string,"p_order": string,"p_to": string }; Returns: number
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"record_administration":
{ Args: { "p_administration": string,"p_note"?: string,"p_pin"?: string,"p_staff"?: string,"p_status": Database["public"]['Enums']["admin_status"],"p_value"?: number }; Returns: Json
                           },
"record_unscheduled":
{ Args: { "p_note"?: string,"p_order": string,"p_pin"?: string,"p_staff"?: string,"p_value"?: number }; Returns: Json
                           },
"resolve_actor":
{ Args: { "p_pin": string,"p_roles": (Database["public"]['Enums']["staff_role"])[],"p_staff": string }; Returns: Record<string, unknown>
                           },
"save_soap":
{ Args: { "p_data": Json,"p_pin"?: string,"p_staff"?: string,"p_visit": string }; Returns: Json
                           },
"session_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["staff_role"]
                           },
"session_staff_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"set_pin":
{ Args: { "p_new_pin": string,"p_staff": string }; Returns: Json
                           },
"stop_order":
{ Args: { "p_order": string,"p_pin"?: string,"p_reason": string,"p_staff"?: string }; Returns: Json
                           },
"undo_administration":
{ Args: { "p_administration": string,"p_pin"?: string,"p_staff"?: string }; Returns: Json
                           },
"update_hospitalization":
{ Args: { "p_data": Json,"p_hospitalization": string,"p_pin"?: string,"p_staff"?: string }; Returns: Json
                           },
"verify_pin":
{ Args: { "p_pin": string,"p_staff": string }; Returns: Json
                           }
          }
          Enums: {
            "admin_status": "pendiente"|"aplicada"|"omitida"|"no_aplica","consent_kind": "privacidad"|"hospitalizacion"|"anestesia"|"cirugia"|"eutanasia"|"otro","discharge_outcome": "alta"|"alta_voluntaria"|"referido"|"fallecido"|"eutanasia","followup_status": "pendiente"|"hecho"|"sin_respuesta"|"cancelado","order_kind": "medicamento"|"fluido"|"procedimiento"|"monitoreo","order_status": "activa"|"suspendida"|"terminada","staff_role": "admin"|"mvz"|"tecnico"|"recepcion"|"dispositivo","triage_level": "rojo"|"naranja"|"amarillo"|"verde","visit_status": "recepcion"|"triage"|"consulta"|"hospitalizado"|"alta"|"cancelada"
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
            "admin_status": ["pendiente", "aplicada", "omitida", "no_aplica"],"consent_kind": ["privacidad", "hospitalizacion", "anestesia", "cirugia", "eutanasia", "otro"],"discharge_outcome": ["alta", "alta_voluntaria", "referido", "fallecido", "eutanasia"],"followup_status": ["pendiente", "hecho", "sin_respuesta", "cancelado"],"order_kind": ["medicamento", "fluido", "procedimiento", "monitoreo"],"order_status": ["activa", "suspendida", "terminada"],"staff_role": ["admin", "mvz", "tecnico", "recepcion", "dispositivo"],"triage_level": ["rojo", "naranja", "amarillo", "verde"],"visit_status": ["recepcion", "triage", "consulta", "hospitalizado", "alta", "cancelada"]
          }
        }
} as const
