
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "app_sessions": {
                  Row: {
                    "assurance": string | null,"auth_session_id": string | null,"created_at": string,"expires_at": string,"identity": NonNullable<Json>,"last_active_at": string,"operator_epoch": string | null,"portal": string | null,"staff_id": string | null,"staff_policy_version": number,"staff_version": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assurance"?: string | null,"auth_session_id"?: string | null,"created_at"?: string,"expires_at": string,"identity": NonNullable<Json>,"last_active_at"?: string,"operator_epoch"?: string | null,"portal"?: string | null,"staff_id"?: string | null,"staff_policy_version"?: number,"staff_version"?: string | null,"token_hash": string
                  }
                  Update: {
                    "assurance"?: string | null,"auth_session_id"?: string | null,"created_at"?: string,"expires_at"?: string,"identity"?: NonNullable<Json>,"last_active_at"?: string,"operator_epoch"?: string | null,"portal"?: string | null,"staff_id"?: string | null,"staff_policy_version"?: number,"staff_version"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "app_sessions_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff_accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "actual_duration_minutes": number | null,"amount_paid": number,"booking_reservation_id": string | null,"checkin_method": string | null,"consultation_end_time": string | null,"consultation_start_time": string | null,"created_at": string,"deleted_at": string | null,"desk_subject_id": string | null,"doctor_id": string,"family_member_id": string | null,"hospital_id": string,"id": string,"is_walk_in": boolean,"notes": string | null,"patient_id": string | null,"payment_method": Database["public"]['Enums']["payment_method"],"payment_status": Database["public"]['Enums']["payment_status"],"prescription": Json | null,"qr_payload": string | null,"slot_date": string,"slot_end_time": string | null,"slot_start_time": string | null,"source": string,"state": Database["public"]['Enums']["appointment_state"],"token_number": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_duration_minutes"?: number | null,"amount_paid"?: number,"booking_reservation_id"?: string | null,"checkin_method"?: string | null,"consultation_end_time"?: string | null,"consultation_start_time"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"desk_subject_id"?: string | null,"doctor_id": string,"family_member_id"?: string | null,"hospital_id": string,"id"?: string,"is_walk_in"?: boolean,"notes"?: string | null,"patient_id"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"],"payment_status"?: Database["public"]['Enums']["payment_status"],"prescription"?: Json | null,"qr_payload"?: string | null,"slot_date": string,"slot_end_time"?: string | null,"slot_start_time"?: string | null,"source"?: string,"state"?: Database["public"]['Enums']["appointment_state"],"token_number": number,"updated_at"?: string
                  }
                  Update: {
                    "actual_duration_minutes"?: number | null,"amount_paid"?: number,"booking_reservation_id"?: string | null,"checkin_method"?: string | null,"consultation_end_time"?: string | null,"consultation_start_time"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"desk_subject_id"?: string | null,"doctor_id"?: string,"family_member_id"?: string | null,"hospital_id"?: string,"id"?: string,"is_walk_in"?: boolean,"notes"?: string | null,"patient_id"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"],"payment_status"?: Database["public"]['Enums']["payment_status"],"prescription"?: Json | null,"qr_payload"?: string | null,"slot_date"?: string,"slot_end_time"?: string | null,"slot_start_time"?: string | null,"source"?: string,"state"?: Database["public"]['Enums']["appointment_state"],"token_number"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_doctor_id_fkey"
      columns: ["doctor_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_family_member_id_fkey"
      columns: ["family_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"created_at": string,"entity_id": string,"entity_type": string,"hospital_id": string | null,"id": string,"ip_address": unknown,"metadata": Json | null,"new_state": string | null,"old_state": string | null,"request_id": string | null,"role": string,"user_agent": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"entity_id": string,"entity_type": string,"hospital_id"?: string | null,"id"?: string,"ip_address"?: unknown,"metadata"?: Json | null,"new_state"?: string | null,"old_state"?: string | null,"request_id"?: string | null,"role": string,"user_agent"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"entity_id"?: string,"entity_type"?: string,"hospital_id"?: string | null,"id"?: string,"ip_address"?: unknown,"metadata"?: Json | null,"new_state"?: string | null,"old_state"?: string | null,"request_id"?: string | null,"role"?: string,"user_agent"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"auth_attempts": {
                  Row: {
                    "attempts": number,"bucket": string,"expires_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"bucket": string,"expires_at": string
                  }
                  Update: {
                    "attempts"?: number,"bucket"?: string,"expires_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"auth_challenges": {
                  Row: {
                    "account_id": string | null,"account_version": string | null,"auth_session_id": string | null,"encrypted_factor": string | null,"expires_at": string,"factor_id": string | null,"patient_id": string | null,"portal": string,"purpose": string,"staff_grant_id": string | null,"staff_scope_versions": (string)[] | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"account_version"?: string | null,"auth_session_id"?: string | null,"encrypted_factor"?: string | null,"expires_at"?: string,"factor_id"?: string | null,"patient_id"?: string | null,"portal": string,"purpose": string,"staff_grant_id"?: string | null,"staff_scope_versions"?: (string)[] | null,"token_hash": string
                  }
                  Update: {
                    "account_id"?: string | null,"account_version"?: string | null,"auth_session_id"?: string | null,"encrypted_factor"?: string | null,"expires_at"?: string,"factor_id"?: string | null,"patient_id"?: string | null,"portal"?: string,"purpose"?: string,"staff_grant_id"?: string | null,"staff_scope_versions"?: (string)[] | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "auth_challenges_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "auth_challenges_staff_grant_id_fkey"
      columns: ["staff_grant_id"]
isOneToOne: false
      referencedRelation: "staff_role_grants"
      referencedColumns: ["id"]
    }
                  ]
                },"auth_factors": {
                  Row: {
                    "account_id": string | null,"encrypted_secret": string,"id": string,"last_step": number,"patient_id": string | null,"portal": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"encrypted_secret": string,"id"?: string,"last_step"?: number,"patient_id"?: string | null,"portal": string
                  }
                  Update: {
                    "account_id"?: string | null,"encrypted_secret"?: string,"id"?: string,"last_step"?: number,"patient_id"?: string | null,"portal"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "auth_factors_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"auth_operator_invitations": {
                  Row: {
                    "account_id": string,"account_version": string,"expires_at": string,"portal": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"account_version": string,"expires_at"?: string,"portal": string,"token_hash": string
                  }
                  Update: {
                    "account_id"?: string,"account_version"?: string,"expires_at"?: string,"portal"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    
                  ]
                },"auth_patient_pending": {
                  Row: {
                    "auth_session_id": string,"auth_user_id": string,"encrypted_state": string,"expires_at": string,"operation": string | null,"remember": boolean,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_session_id": string,"auth_user_id": string,"encrypted_state": string,"expires_at"?: string,"operation"?: string | null,"remember": boolean,"token_hash": string
                  }
                  Update: {
                    "auth_session_id"?: string,"auth_user_id"?: string,"encrypted_state"?: string,"expires_at"?: string,"operation"?: string | null,"remember"?: boolean,"token_hash"?: string
                  }
                  Relationships: [
                    
                  ]
                },"auth_provider_state": {
                  Row: {
                    "access_expires_at": string,"auth_session_id": string,"encrypted_state": string,"refresh_lease": string | null,"refresh_started_at": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_expires_at": string,"auth_session_id": string,"encrypted_state": string,"refresh_lease"?: string | null,"refresh_started_at"?: string | null,"token_hash": string
                  }
                  Update: {
                    "access_expires_at"?: string,"auth_session_id"?: string,"encrypted_state"?: string,"refresh_lease"?: string | null,"refresh_started_at"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "auth_provider_state_token_hash_fkey"
      columns: ["token_hash"]
isOneToOne: true
      referencedRelation: "app_sessions"
      referencedColumns: ["token_hash"]
    }
                  ]
                },"clinic_holidays": {
                  Row: {
                    "created_at": string,"holiday_date": string,"hospital_id": string,"id": string,"reason": string,"recurring": boolean,"recurring_rule": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"holiday_date": string,"hospital_id": string,"id"?: string,"reason": string,"recurring"?: boolean,"recurring_rule"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"holiday_date"?: string,"hospital_id"?: string,"id"?: string,"reason"?: string,"recurring"?: boolean,"recurring_rule"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinic_holidays_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"digital_forms": {
                  Row: {
                    "active": boolean,"created_at": string,"description": string | null,"hospital_id": string,"id": string,"name": string,"required": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"description"?: string | null,"hospital_id": string,"id"?: string,"name": string,"required"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"description"?: string | null,"hospital_id"?: string,"id"?: string,"name"?: string,"required"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "digital_forms_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"doctor_schedules": {
                  Row: {
                    "created_at": string,"day_of_week": number,"doctor_id": string,"effective_from": string,"effective_to": string | null,"id": string,"shift_end": string,"shift_start": string,"slot_duration_minutes": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"day_of_week": number,"doctor_id": string,"effective_from"?: string,"effective_to"?: string | null,"id"?: string,"shift_end": string,"shift_start": string,"slot_duration_minutes"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"day_of_week"?: number,"doctor_id"?: string,"effective_from"?: string,"effective_to"?: string | null,"id"?: string,"shift_end"?: string,"shift_start"?: string,"slot_duration_minutes"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "doctor_schedules_doctor_id_fkey"
      columns: ["doctor_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id"]
    }
                  ]
                },"doctors": {
                  Row: {
                    "avatar_url": string | null,"avg_consult_duration_minutes": number,"bio": string | null,"cabin_number": string,"consultation_fee": number,"created_at": string,"delay_minutes": number,"deleted_at": string | null,"experience_years": number,"full_name": string,"hospital_id": string,"id": string,"is_available": boolean,"is_paused": boolean,"qualifications": string,"specialization": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"avg_consult_duration_minutes"?: number,"bio"?: string | null,"cabin_number": string,"consultation_fee"?: number,"created_at"?: string,"delay_minutes"?: number,"deleted_at"?: string | null,"experience_years"?: number,"full_name": string,"hospital_id": string,"id"?: string,"is_available"?: boolean,"is_paused"?: boolean,"qualifications": string,"specialization": string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"avg_consult_duration_minutes"?: number,"bio"?: string | null,"cabin_number"?: string,"consultation_fee"?: number,"created_at"?: string,"delay_minutes"?: number,"deleted_at"?: string | null,"experience_years"?: number,"full_name"?: string,"hospital_id"?: string,"id"?: string,"is_available"?: boolean,"is_paused"?: boolean,"qualifications"?: string,"specialization"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "doctors_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"family_members": {
                  Row: {
                    "age": number,"created_at": string,"deleted_at": string | null,"full_name": string,"gender": Database["public"]['Enums']["gender_type"],"id": string,"phone": string | null,"primary_patient_id": string,"relationship": Database["public"]['Enums']["relationship_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "age": number,"created_at"?: string,"deleted_at"?: string | null,"full_name": string,"gender"?: Database["public"]['Enums']["gender_type"],"id"?: string,"phone"?: string | null,"primary_patient_id": string,"relationship": Database["public"]['Enums']["relationship_type"],"updated_at"?: string
                  }
                  Update: {
                    "age"?: number,"created_at"?: string,"deleted_at"?: string | null,"full_name"?: string,"gender"?: Database["public"]['Enums']["gender_type"],"id"?: string,"phone"?: string | null,"primary_patient_id"?: string,"relationship"?: Database["public"]['Enums']["relationship_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_members_primary_patient_id_fkey"
      columns: ["primary_patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"hospital_devices": {
                  Row: {
                    "created_at": string,"device_id": string,"device_type": Database["public"]['Enums']["device_type"],"doctor_id": string,"hospital_id": string,"last_seen_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"device_id"?: string,"device_type": Database["public"]['Enums']["device_type"],"doctor_id": string,"hospital_id": string,"last_seen_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"device_id"?: string,"device_type"?: Database["public"]['Enums']["device_type"],"doctor_id"?: string,"hospital_id"?: string,"last_seen_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hospital_devices_doctor_id_fkey"
      columns: ["doctor_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hospital_devices_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"hospitals": {
                  Row: {
                    "address": string,"city": string,"closing_time": string,"created_at": string,"deleted_at": string | null,"departments": (string)[],"email": string,"id": string,"name": string,"opening_time": string,"phone": string,"pincode": string,"settings": NonNullable<Json>,"state": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"city": string,"closing_time"?: string,"created_at"?: string,"deleted_at"?: string | null,"departments"?: (string)[],"email": string,"id"?: string,"name": string,"opening_time"?: string,"phone": string,"pincode": string,"settings"?: NonNullable<Json>,"state": string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string,"city"?: string,"closing_time"?: string,"created_at"?: string,"deleted_at"?: string | null,"departments"?: (string)[],"email"?: string,"id"?: string,"name"?: string,"opening_time"?: string,"phone"?: string,"pincode"?: string,"settings"?: NonNullable<Json>,"state"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notification_deliveries": {
                  Row: {
                    "attempted_at": string | null,"channel": Database["public"]['Enums']["delivery_channel"],"delivered_at": string | null,"error_message": string | null,"id": string,"notification_id": string,"provider_message_id": string | null,"status": Database["public"]['Enums']["delivery_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "attempted_at"?: string | null,"channel": Database["public"]['Enums']["delivery_channel"],"delivered_at"?: string | null,"error_message"?: string | null,"id"?: string,"notification_id": string,"provider_message_id"?: string | null,"status"?: Database["public"]['Enums']["delivery_status"]
                  }
                  Update: {
                    "attempted_at"?: string | null,"channel"?: Database["public"]['Enums']["delivery_channel"],"delivered_at"?: string | null,"error_message"?: string | null,"id"?: string,"notification_id"?: string,"provider_message_id"?: string | null,"status"?: Database["public"]['Enums']["delivery_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_deliveries_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: false
      referencedRelation: "notifications"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"hospital_id": string,"id": string,"patient_id": string | null,"scheduled_at": string | null,"sent_at": string | null,"status": Database["public"]['Enums']["notification_status"],"template_id": string,"type": Database["public"]['Enums']["notification_type"],"variables": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"hospital_id": string,"id"?: string,"patient_id"?: string | null,"scheduled_at"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["notification_status"],"template_id": string,"type": Database["public"]['Enums']["notification_type"],"variables"?: NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"hospital_id"?: string,"id"?: string,"patient_id"?: string | null,"scheduled_at"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["notification_status"],"template_id"?: string,"type"?: Database["public"]['Enums']["notification_type"],"variables"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"patients": {
                  Row: {
                    "address": string | null,"age": number,"blood_group": string | null,"communication_prefs": NonNullable<Json>,"created_at": string,"deleted_at": string | null,"email": string | null,"emergency_contact": string | null,"full_name": string,"gender": Database["public"]['Enums']["gender_type"],"id": string,"phone": string,"privacy_accepted_at": string | null,"privacy_notice_version": string | null,"prn": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"age": number,"blood_group"?: string | null,"communication_prefs"?: NonNullable<Json>,"created_at"?: string,"deleted_at"?: string | null,"email"?: string | null,"emergency_contact"?: string | null,"full_name": string,"gender"?: Database["public"]['Enums']["gender_type"],"id"?: string,"phone": string,"privacy_accepted_at"?: string | null,"privacy_notice_version"?: string | null,"prn": string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"age"?: number,"blood_group"?: string | null,"communication_prefs"?: NonNullable<Json>,"created_at"?: string,"deleted_at"?: string | null,"email"?: string | null,"emergency_contact"?: string | null,"full_name"?: string,"gender"?: Database["public"]['Enums']["gender_type"],"id"?: string,"phone"?: string,"privacy_accepted_at"?: string | null,"privacy_notice_version"?: string | null,"prn"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"appointment_id": string,"created_at": string,"deleted_at": string | null,"id": string,"method": Database["public"]['Enums']["payment_method"],"patient_id": string,"razorpay_order_id": string | null,"razorpay_payment_id": string | null,"razorpay_signature": string | null,"status": Database["public"]['Enums']["payment_status"],"updated_at": string,"webhook_payload": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"appointment_id": string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"],"patient_id": string,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"razorpay_signature"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string,"webhook_payload"?: Json | null
                  }
                  Update: {
                    "amount"?: number,"appointment_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"],"patient_id"?: string,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"razorpay_signature"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string,"webhook_payload"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_operators": {
                  Row: {
                    "auth_user_id": string,"disabled_at": string | null,"epoch": string,"id": string,"password_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_user_id": string,"disabled_at"?: string | null,"epoch"?: string,"id"?: string,"password_hash": string
                  }
                  Update: {
                    "auth_user_id"?: string,"disabled_at"?: string | null,"epoch"?: string,"id"?: string,"password_hash"?: string
                  }
                  Relationships: [
                    
                  ]
                },"prescriptions": {
                  Row: {
                    "advice": string | null,"appointment_id": string,"created_at": string,"diagnosis": (string)[],"id": string,"medications": NonNullable<Json>,"next_follow_up_date": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "advice"?: string | null,"appointment_id": string,"created_at"?: string,"diagnosis"?: (string)[],"id"?: string,"medications"?: NonNullable<Json>,"next_follow_up_date"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "advice"?: string | null,"appointment_id"?: string,"created_at"?: string,"diagnosis"?: (string)[],"id"?: string,"medications"?: NonNullable<Json>,"next_follow_up_date"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "prescriptions_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    }
                  ]
                },"qr_nonces": {
                  Row: {
                    "appointment_id": string,"consumed": boolean,"consumed_at": string | null,"created_at": string,"expires_at": string,"nonce_hash": string,"purpose": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id": string,"consumed"?: boolean,"consumed_at"?: string | null,"created_at"?: string,"expires_at": string,"nonce_hash": string,"purpose"?: string
                  }
                  Update: {
                    "appointment_id"?: string,"consumed"?: boolean,"consumed_at"?: string | null,"created_at"?: string,"expires_at"?: string,"nonce_hash"?: string,"purpose"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "qr_nonces_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    }
                  ]
                },"queue_positions": {
                  Row: {
                    "appointment_id": string,"calculated_at": string,"estimated_wait_minutes": number | null,"id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id": string,"calculated_at"?: string,"estimated_wait_minutes"?: number | null,"id"?: string,"position": number
                  }
                  Update: {
                    "appointment_id"?: string,"calculated_at"?: string,"estimated_wait_minutes"?: number | null,"id"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "queue_positions_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_accounts": {
                  Row: {
                    "auth_user_id": string | null,"created_at": string,"credential_version": string,"deleted_at": string | null,"disabled_at": string | null,"doctor_id": string | null,"email": string | null,"full_name": string,"hospital_id": string,"id": string,"last_attendance_at": string | null,"pin_hash": string,"present_today": boolean,"role": Database["public"]['Enums']["staff_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_user_id"?: string | null,"created_at"?: string,"credential_version"?: string,"deleted_at"?: string | null,"disabled_at"?: string | null,"doctor_id"?: string | null,"email"?: string | null,"full_name": string,"hospital_id": string,"id"?: string,"last_attendance_at"?: string | null,"pin_hash": string,"present_today"?: boolean,"role": Database["public"]['Enums']["staff_role"],"updated_at"?: string
                  }
                  Update: {
                    "auth_user_id"?: string | null,"created_at"?: string,"credential_version"?: string,"deleted_at"?: string | null,"disabled_at"?: string | null,"doctor_id"?: string | null,"email"?: string | null,"full_name"?: string,"hospital_id"?: string,"id"?: string,"last_attendance_at"?: string | null,"pin_hash"?: string,"present_today"?: boolean,"role"?: Database["public"]['Enums']["staff_role"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_accounts_doctor_id_fkey"
      columns: ["doctor_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_accounts_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_identities": {
                  Row: {
                    "created_at": string,"revoked_at": string | null,"scope_version": string,"staff_id": string,"verified_audit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"revoked_at"?: string | null,"scope_version"?: string,"staff_id": string,"verified_audit_id": string
                  }
                  Update: {
                    "created_at"?: string,"revoked_at"?: string | null,"scope_version"?: string,"staff_id"?: string,"verified_audit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_identities_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: true
      referencedRelation: "staff_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_identities_verified_audit_id_fkey"
      columns: ["verified_audit_id"]
isOneToOne: false
      referencedRelation: "audit_logs"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_memberships": {
                  Row: {
                    "approval_audit_id": string | null,"created_at": string,"employee_id": string,"hospital_id": string,"id": string,"revoked_at": string | null,"scope_version": string,"staff_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_audit_id"?: string | null,"created_at"?: string,"employee_id": string,"hospital_id": string,"id"?: string,"revoked_at"?: string | null,"scope_version"?: string,"staff_id": string
                  }
                  Update: {
                    "approval_audit_id"?: string | null,"created_at"?: string,"employee_id"?: string,"hospital_id"?: string,"id"?: string,"revoked_at"?: string | null,"scope_version"?: string,"staff_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_memberships_approval_audit_id_fkey"
      columns: ["approval_audit_id"]
isOneToOne: false
      referencedRelation: "audit_logs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_memberships_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_memberships_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff_identities"
      referencedColumns: ["staff_id"]
    }
                  ]
                },"staff_role_grants": {
                  Row: {
                    "approval_audit_id": string | null,"created_at": string,"doctor_id": string | null,"hospital_id": string,"id": string,"membership_id": string,"revocation_audit_id": string | null,"revoked_at": string | null,"role": Database["public"]['Enums']["staff_role"],"scope_version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_audit_id"?: string | null,"created_at"?: string,"doctor_id"?: string | null,"hospital_id": string,"id"?: string,"membership_id": string,"revocation_audit_id"?: string | null,"revoked_at"?: string | null,"role": Database["public"]['Enums']["staff_role"],"scope_version"?: string
                  }
                  Update: {
                    "approval_audit_id"?: string | null,"created_at"?: string,"doctor_id"?: string | null,"hospital_id"?: string,"id"?: string,"membership_id"?: string,"revocation_audit_id"?: string | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["staff_role"],"scope_version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_role_grants_approval_audit_id_fkey"
      columns: ["approval_audit_id"]
isOneToOne: false
      referencedRelation: "audit_logs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_role_grants_doctor_id_hospital_id_fkey"
      columns: ["doctor_id","hospital_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "staff_role_grants_membership_id_hospital_id_fkey"
      columns: ["membership_id","hospital_id"]
isOneToOne: false
      referencedRelation: "staff_memberships"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "staff_role_grants_revocation_audit_id_fkey"
      columns: ["revocation_audit_id"]
isOneToOne: false
      referencedRelation: "audit_logs"
      referencedColumns: ["id"]
    }
                  ]
                },"webhook_events": {
                  Row: {
                    "error_message": string | null,"event_type": string,"id": string,"payload": NonNullable<Json>,"payment_id": string | null,"processed": boolean,"processed_at": string | null,"provider": string,"received_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "error_message"?: string | null,"event_type": string,"id"?: string,"payload": NonNullable<Json>,"payment_id"?: string | null,"processed"?: boolean,"processed_at"?: string | null,"provider": string,"received_at"?: string
                  }
                  Update: {
                    "error_message"?: string | null,"event_type"?: string,"id"?: string,"payload"?: NonNullable<Json>,"payment_id"?: string | null,"processed"?: boolean,"processed_at"?: string | null,"provider"?: string,"received_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "webhook_events_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "allow_auth_attempt":
{ Args: { "p_bucket": string,"p_max_attempts"?: number,"p_window_seconds"?: number }; Returns: boolean
                           },
"allow_auth_attempt_pair":
{ Args: { "p_bucket": string,"p_max_attempts": number,"p_previous_bucket": string,"p_window_seconds": number }; Returns: boolean
                           },
"appeal_patient_recovery":
{ Args: { "p_intake_hash": string }; Returns: undefined
                           },
"approve_platform_quorum":
{ Args: { "p_case": string,"p_custodians": (string)[],"p_deadline": number,"p_environment": string,"p_incident": string,"p_invitation_hash": string,"p_macs": (string)[] }; Returns: boolean
                           },
"begin_scoped_staff_challenge":
{ Args: { "p_credential_version": string,"p_grant_id": string,"p_hash": string,"p_staff_id": string }; Returns: boolean
                           },
"branch_command":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"branch_enroll":
{ Args: { "p_input": Json }; Returns: Json
                           },
"claim_walk_in":
{ Args: { "p_age": number,"p_doctor_id": string,"p_full_name": string,"p_gender": Database["public"]['Enums']["gender_type"],"p_hospital_id": string,"p_notes"?: string,"p_phone": string }; Returns: {
              "appointment_id": string,"patient_id": string,"receipt": string,"token_number": number
            }[]
                           },
"cleanup_expired_auth_attempts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"cleanup_expired_auth_sessions":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"cleanup_portal_auth_state":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"complete_patient_onboarding":
{ Args: { "p_access_expires": string,"p_age"?: number,"p_encrypted_state": string,"p_full_name"?: string,"p_gender"?: Database["public"]['Enums']["gender_type"],"p_pending_hash": string,"p_session_hash": string }; Returns: string
                           },
"consume_patient_mfa_challenge":
{ Args: { "p_access_expires": string,"p_encrypted_state": string,"p_factor_id": string,"p_pending_hash": string,"p_session_hash": string,"p_step": number }; Returns: string
                           },
"contain_compromised_operator":
{ Args: { "p_actor_hash": string,"p_evidence": string,"p_hospital": string,"p_subject": string }; Returns: boolean
                           },
"create_patient_mfa_challenge":
{ Args: { "p_pending_hash": string }; Returns: boolean
                           },
"current_user_hospital_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_user_role":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_user_staff_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_user_subject_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"deactivate_staff":
{ Args: { "p_staff_id": string }; Returns: boolean
                           },
"enroll_patient_auth_factor":
{ Args: { "p_encrypted_factor": string,"p_factor_id": string,"p_session_hash": string }; Returns: boolean
                           },
"execute_operator_suspension":
{ Args: { "p_actor_hash": string,"p_case": string,"p_execution": string }; Returns: string
                           },
"execute_patient_recovery":
{ Args: { "p_actor_hash": string,"p_case": string,"p_execution": string }; Returns: boolean
                           },
"finish_enrolled_operator_login":
{ Args: { "p_auth_session_id": string,"p_challenge_hash": string,"p_factor_id": string,"p_portal": string,"p_step": number,"p_token_hash": string }; Returns: string
                           },
"finish_operator_login":
{ Args: { "p_auth_session_id": string,"p_challenge_hash": string,"p_factor_id": string,"p_portal": string,"p_step": number,"p_token_hash": string }; Returns: string
                           },
"finish_patient_recovery_enrollment":
{ Args: { "p_attempt": number,"p_enrollment_hash": string,"p_factor": string,"p_intake_hash": string,"p_step": number }; Returns: boolean
                           },
"finish_platform_enrollment":
{ Args: { "p_attempt": number,"p_case": string,"p_enrollment_hash": string,"p_factor": string,"p_step": number,"p_user": string }; Returns: boolean
                           },
"finish_scoped_staff_login":
{ Args: { "p_auth_session_id": string,"p_challenge_hash": string,"p_enrolling": boolean,"p_factor_id": string,"p_step": number,"p_token_hash": string }; Returns: string
                           },
"generate_qr_payload":
{ Args: { "p_appointment_id": string,"p_nonce"?: string }; Returns: string
                           },
"get_current_session_hospital_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_current_session_role":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_current_session_staff_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_session_identity":
{ Args: { "p_token_hash": string }; Returns: Json
                           },
"intake_patient_recovery":
{ Args: { "p_intake_hash": string }; Returns: boolean
                           },
"invalidate_operator_sessions":
{ Args: { "p_account_id": string,"p_portal": string,"p_reset_mfa"?: boolean }; Returns: boolean
                           },
"issue_operator_onboarding":
{ Args: { "p_account_id": string,"p_auth_user_id": string,"p_credential_hash": string,"p_hospital_id": string,"p_invitation_hash": string,"p_operator_reference": string,"p_portal": string,"p_recovery"?: boolean }; Returns: boolean
                           },
"issue_patient_recovery_invitation":
{ Args: { "p_actor_hash": string,"p_case": string,"p_invitation_hash": string }; Returns: string
                           },
"issue_platform_invitation":
{ Args: { "p_actor_hash": string,"p_case": string,"p_invitation_hash": string }; Returns: string
                           },
"list_staff_contexts":
{ Args: { "p_token_hash": string }; Returns: Json
                           },
"lookup_reserved_principal":
{ Args: { "p_account_id": string,"p_portal": string }; Returns: string
                           },
"manage_station_lease":
{ Args: { "p_action": string,"p_device_id": string }; Returns: Json
                           },
"mint_station_identifier":
{ Args: { "p_appointment_id": string }; Returns: Json
                           },
"note_platform_reconciliation":
{ Args: { "p_attempt": number,"p_case": string,"p_enrollment_hash": string }; Returns: undefined
                           },
"open_patient_session":
{ Args: { "p_auth_session_id": string,"p_auth_user_id": string,"p_remember": boolean,"p_token_hash": string }; Returns: string
                           },
"patient_profile_exists_for_subject":
{ Args: { "p_subject": string }; Returns: boolean
                           },
"patient_recovery_otp_destination":
{ Args: { "p_intake_hash": string,"p_invitation_hash": string }; Returns: string
                           },
"phase7c_attendance_command":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7c_availability":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7c_command":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7c_read_doctor_profile":
{ Args: { "p_doctor_id": string }; Returns: Json
                           },
"phase7c_schedule_command":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7d_complete_registration":
{ Args: { "p_access_expires": string,"p_acknowledged": boolean,"p_age": number,"p_encrypted_state": string,"p_full_name": string,"p_gender_response": string,"p_pending_hash": string,"p_session_hash": string }; Returns: string
                           },
"phase7d_patient":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7d_resolve_card":
{ Args: { "p_actor": string,"p_digest": string }; Returns: Json
                           },
"phase7e_booking":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7e_synthetic_checkout":
{ Args: { "p_actor": string,"p_fixture_key": string,"p_reservation": string }; Returns: boolean
                           },
"phase7f_desk":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7f_patient":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7g_queue":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7h_patient_queue":
{ Args: { "p_actor": string,"p_fixture_key": string }; Returns: Json
                           },
"phase7i_finance":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7i_payment":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7i_provider_event":
{ Args: { "p_body": string,"p_event_id": string,"p_fixture_key": string,"p_signature": string }; Returns: Json
                           },
"phase7j_delivery":
{ Args: { "p_fixture_key": string,"p_input": Json }; Returns: Json
                           },
"phase7j_notifications":
{ Args: { "p_actor": string,"p_input": Json }; Returns: Json
                           },
"phase7j_overview":
{ Args: { "p_actor": string,"p_portal": string }; Returns: Json
                           },
"phase7k_export":
{ Args: { "p_actor": string,"p_input": Json,"p_portal": string }; Returns: Json
                           },
"phase7k_notices":
{ Args: { "p_actor": string,"p_input": Json,"p_portal": string }; Returns: Json
                           },
"phase7k_report":
{ Args: { "p_actor": string,"p_input": Json,"p_portal": string }; Returns: Json
                           },
"phase7k_summarize":
{ Args: { "p_anchor": string,"p_hospital": string,"p_period": string }; Returns: number
                           },
"prepare_operator_enrollment":
{ Args: { "p_challenge_hash": string,"p_encrypted_factor": string,"p_factor_id": string,"p_invitation_hash": string,"p_portal": string }; Returns: boolean
                           },
"prepare_patient_recovery_enrollment":
{ Args: { "p_attempt": number,"p_encrypted_factor": string,"p_enrollment_hash": string,"p_factor": string,"p_intake_hash": string,"p_invitation_hash": string,"p_native": string }; Returns: boolean
                           },
"prepare_platform_enrollment":
{ Args: { "p_case": string,"p_contact_hash": string,"p_encrypted_factor": string,"p_enrollment_hash": string,"p_factor": string,"p_invitation_hash": string,"p_operator": string,"p_password": string }; Returns: boolean
                           },
"prepare_staff_context_switch":
{ Args: { "p_hospital_id": string,"p_role": string,"p_token_hash": string }; Returns: Json
                           },
"read_appointment_operations":
{ Args: { "p_appointment_id": string }; Returns: Json
                           },
"read_hospital_operations":
{ Args: { "p_hospital_id": string }; Returns: Json
                           },
"read_station_display":
{ Args: { "p_credential": string,"p_device_id": string }; Returns: Json
                           },
"record_authentication_audit_event":
{ Args: { "p_action": string,"p_actor_id": string,"p_hospital_id": string,"p_request_id": string,"p_role": string }; Returns: undefined
                           },
"record_staff_activity":
{ Args: { "p_token_hash": string }; Returns: boolean
                           },
"register_hospital":
{ Args: { "p_address": string,"p_admin_email": string,"p_admin_name": string,"p_city": string,"p_departments"?: (string)[],"p_email": string,"p_name": string,"p_phone": string,"p_pincode": string,"p_state": string }; Returns: {
              "admin_staff_id": string,"hospital_id": string
            }[]
                           },
"request_operator_suspension":
{ Args: { "p_actor_hash": string,"p_evidence": string,"p_hospital": string,"p_subject": string }; Returns: string
                           },
"request_patient_recovery":
{ Args: { "p_action": string,"p_actor_hash": string,"p_appointment": string,"p_corroboration": string,"p_evidence": string,"p_hospital": string,"p_intake_hash": string,"p_method": string,"p_patient": string }; Returns: string
                           },
"request_platform_appointment":
{ Args: { "p_actor_hash": string,"p_evidence": string,"p_nominee": string }; Returns: string
                           },
"reset_hospital_operator":
{ Args: { "p_actor_session_hash": string,"p_invitation_hash": string,"p_new_hash": string,"p_request_id": string,"p_target_id": string }; Returns: boolean
                           },
"resolve_staff_login_grant":
{ Args: { "p_hospital_id": string,"p_role": string,"p_staff_id": string }; Returns: string
                           },
"review_operator_suspension":
{ Args: { "p_actor_hash": string,"p_approve": boolean,"p_case": string,"p_revision": number }; Returns: boolean
                           },
"review_patient_recovery":
{ Args: { "p_actor_hash": string,"p_case": string,"p_decision": string,"p_revision": number }; Returns: boolean
                           },
"review_platform_appointment":
{ Args: { "p_actor_hash": string,"p_approve": boolean,"p_case": string,"p_revision": number }; Returns: boolean
                           },
"revise_operator_suspension":
{ Args: { "p_actor_hash": string,"p_case": string,"p_evidence": string }; Returns: boolean
                           },
"revise_platform_appointment":
{ Args: { "p_actor_hash": string,"p_case": string,"p_evidence": string }; Returns: boolean
                           },
"revoke_auth_session":
{ Args: { "p_portal": string,"p_token_hash": string }; Returns: boolean
                           },
"revoke_patient_auth_factor":
{ Args: { "p_factor_id": string,"p_session_hash": string,"p_step": number }; Returns: boolean
                           },
"revoke_patient_portal_sessions":
{ Args: { "p_token_hash": string }; Returns: boolean
                           },
"revoke_patient_recovery":
{ Args: { "p_actor_hash": string,"p_case": string }; Returns: boolean
                           },
"rewrap_auth_provider_state":
{ Args: { "p_native_id": string,"p_portal": string,"p_previous_sha256": string,"p_replacement": string,"p_token_hash": string }; Returns: boolean
                           },
"staff_enroll":
{ Args: { "p_input": Json }; Returns: Json
                           },
"switch_staff_context":
{ Args: { "p_access_expires_at": string,"p_encrypted_state": string,"p_grant_id": string,"p_new_native_id": string,"p_new_token_hash": string,"p_token_hash": string }; Returns: string
                           },
"take_patient_recovery_attempt":
{ Args: { "p_intake_hash": string,"p_prepared": boolean,"p_proof_hash": string }; Returns: Json
                           },
"take_platform_confirmation":
{ Args: { "p_case": string,"p_enrollment_hash": string }; Returns: Json
                           },
"touch_auth_session":
{ Args: { "p_portal": string,"p_token_hash": string }; Returns: Json
                           },
"transition_appointment_state":
{ Args: { "p_appointment_id": string,"p_expected_state": Database["public"]['Enums']["appointment_state"],"p_new_state": Database["public"]['Enums']["appointment_state"],"p_notes"?: string }; Returns: {
              "appointment": Database["public"]['Tables']["appointments"]['Row'],"success": boolean
            }[]
                           },
"validate_qr_signing_key":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"validate_staff_session":
{ Args: { "p_staff_id": string }; Returns: boolean
                           },
"verify_patient_totp_and_consume":
{ Args: { "p_factor_id": string,"p_session_hash": string,"p_step": number }; Returns: boolean
                           },
"verify_qr_payload":
{ Args: { "p_payload": string }; Returns: string
                           },
"verify_station_identifier":
{ Args: { "p_credential": string,"p_device_id": string,"p_identifier": string }; Returns: Json
                           }
          }
          Enums: {
            "appointment_state": "BOOKED"|"CHECKED_IN"|"IN_CONSULT"|"COMPLETED"|"CANCELLED"|"NO_SHOW"|"SKIPPED","delivery_channel": "SMS"|"WHATSAPP"|"PUSH"|"EMAIL","delivery_status": "QUEUED"|"SENT"|"DELIVERED"|"FAILED"|"BOUNCED","device_type": "SCAN"|"DISPLAY","gender_type": "MALE"|"FEMALE"|"OTHER","notification_status": "PENDING"|"SENT"|"DELIVERED"|"FAILED"|"CANCELLED","notification_type": "BOOKING_CONFIRMATION"|"QUEUE_UPDATE"|"DELAY_ALERT"|"FOLLOW_UP_REMINDER"|"PAYMENT_RECEIPT"|"WALKIN_RECEIPT","payment_method": "CASH"|"UPI"|"CARD"|"RAZORPAY"|"ONLINE_MOCK","payment_status": "PENDING"|"PAID"|"REFUNDED"|"FAILED","relationship_type": "SPOUSE"|"CHILD"|"PARENT"|"SIBLING"|"OTHER","staff_role": "doctor"|"receptionist"|"admin"|"superadmin"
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
  "public": {
          Enums: {
            "appointment_state": ["BOOKED", "CHECKED_IN", "IN_CONSULT", "COMPLETED", "CANCELLED", "NO_SHOW", "SKIPPED"],"delivery_channel": ["SMS", "WHATSAPP", "PUSH", "EMAIL"],"delivery_status": ["QUEUED", "SENT", "DELIVERED", "FAILED", "BOUNCED"],"device_type": ["SCAN", "DISPLAY"],"gender_type": ["MALE", "FEMALE", "OTHER"],"notification_status": ["PENDING", "SENT", "DELIVERED", "FAILED", "CANCELLED"],"notification_type": ["BOOKING_CONFIRMATION", "QUEUE_UPDATE", "DELAY_ALERT", "FOLLOW_UP_REMINDER", "PAYMENT_RECEIPT", "WALKIN_RECEIPT"],"payment_method": ["CASH", "UPI", "CARD", "RAZORPAY", "ONLINE_MOCK"],"payment_status": ["PENDING", "PAID", "REFUNDED", "FAILED"],"relationship_type": ["SPOUSE", "CHILD", "PARENT", "SIBLING", "OTHER"],"staff_role": ["doctor", "receptionist", "admin", "superadmin"]
          }
        }
} as const
