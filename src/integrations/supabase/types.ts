
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "app_config": {
                  Row: {
                    "description": string,"is_public": boolean,"key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string,"is_public"?: boolean,"key": string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Update: {
                    "description"?: string,"is_public"?: boolean,"key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor": string | null,"at": string,"changes": NonNullable<Json>,"id": number,"row_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor"?: string | null,"at"?: string,"changes"?: NonNullable<Json>,"id"?: never,"row_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor"?: string | null,"at"?: string,"changes"?: NonNullable<Json>,"id"?: never,"row_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"auth_rate_events": {
                  Row: {
                    "bucket": string,"created_at": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket": string,"created_at"?: string,"id"?: never
                  }
                  Update: {
                    "bucket"?: string,"created_at"?: string,"id"?: never
                  }
                  Relationships: [
                    
                  ]
                },"client_error_reports": {
                  Row: {
                    "app_version": string | null,"created_at": string,"id": number,"message": string,"platform": string | null,"route": string | null,"stack": string | null,"user_agent": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "app_version"?: string | null,"created_at"?: string,"id"?: never,"message": string,"platform"?: string | null,"route"?: string | null,"stack"?: string | null,"user_agent"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "app_version"?: string | null,"created_at"?: string,"id"?: never,"message"?: string,"platform"?: string | null,"route"?: string | null,"stack"?: string | null,"user_agent"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"contractor_follows": {
                  Row: {
                    "contractor_id": string,"created_at": string,"follower_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contractor_id": string,"created_at"?: string,"follower_id"?: string
                  }
                  Update: {
                    "contractor_id"?: string,"created_at"?: string,"follower_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contractor_follows_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contractor_follows_follower_id_fkey"
      columns: ["follower_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"contractor_kyc": {
                  Row: {
                    "aadhar_number": string | null,"additional_phones": (string)[],"business_registration_url": string | null,"contact_phone": string | null,"extra": NonNullable<Json>,"govt_id_url": string | null,"reference_details": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aadhar_number"?: string | null,"additional_phones"?: (string)[],"business_registration_url"?: string | null,"contact_phone"?: string | null,"extra"?: NonNullable<Json>,"govt_id_url"?: string | null,"reference_details"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "aadhar_number"?: string | null,"additional_phones"?: (string)[],"business_registration_url"?: string | null,"contact_phone"?: string | null,"extra"?: NonNullable<Json>,"govt_id_url"?: string | null,"reference_details"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"contractor_portfolio": {
                  Row: {
                    "contractor_id": string,"created_at": string,"description": string | null,"id": string,"image_url": string,"is_before": boolean | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contractor_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"image_url": string,"is_before"?: boolean | null,"title"?: string
                  }
                  Update: {
                    "contractor_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"image_url"?: string,"is_before"?: boolean | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contractor_portfolio_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"contractor_profiles": {
                  Row: {
                    "address": string | null,"approval_status": string,"areas_served": (string)[] | null,"banner_url": string | null,"bio": string | null,"business_name": string,"category": Database["public"]['Enums']["contractor_category"],"city": string | null,"created_at": string,"id": string,"is_verified": boolean | null,"onboarding_completed": boolean | null,"portfolio_images": (string)[] | null,"pricing_max": number | null,"pricing_min": number | null,"reference_contacts": Json | null,"trust_score": number | null,"updated_at": string,"user_id": string,"verification_level": number | null,"years_experience": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"approval_status"?: string,"areas_served"?: (string)[] | null,"banner_url"?: string | null,"bio"?: string | null,"business_name"?: string,"category"?: Database["public"]['Enums']["contractor_category"],"city"?: string | null,"created_at"?: string,"id"?: string,"is_verified"?: boolean | null,"onboarding_completed"?: boolean | null,"portfolio_images"?: (string)[] | null,"pricing_max"?: number | null,"pricing_min"?: number | null,"reference_contacts"?: Json | null,"trust_score"?: number | null,"updated_at"?: string,"user_id": string,"verification_level"?: number | null,"years_experience"?: number | null
                  }
                  Update: {
                    "address"?: string | null,"approval_status"?: string,"areas_served"?: (string)[] | null,"banner_url"?: string | null,"bio"?: string | null,"business_name"?: string,"category"?: Database["public"]['Enums']["contractor_category"],"city"?: string | null,"created_at"?: string,"id"?: string,"is_verified"?: boolean | null,"onboarding_completed"?: boolean | null,"portfolio_images"?: (string)[] | null,"pricing_max"?: number | null,"pricing_min"?: number | null,"reference_contacts"?: Json | null,"trust_score"?: number | null,"updated_at"?: string,"user_id"?: string,"verification_level"?: number | null,"years_experience"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contractor_profiles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contractor_profiles_user_id_public_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"contractor_project_experiences": {
                  Row: {
                    "client_name": string | null,"client_phone": string | null,"contractor_id": string,"created_at": string,"description": string | null,"end_month": number | null,"end_year": number | null,"id": string,"is_ongoing": boolean,"project_budget": number | null,"project_images": (string)[] | null,"project_location": string | null,"project_title": string,"project_type": string,"start_month": number,"start_year": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_name"?: string | null,"client_phone"?: string | null,"contractor_id": string,"created_at"?: string,"description"?: string | null,"end_month"?: number | null,"end_year"?: number | null,"id"?: string,"is_ongoing"?: boolean,"project_budget"?: number | null,"project_images"?: (string)[] | null,"project_location"?: string | null,"project_title": string,"project_type"?: string,"start_month": number,"start_year": number,"updated_at"?: string
                  }
                  Update: {
                    "client_name"?: string | null,"client_phone"?: string | null,"contractor_id"?: string,"created_at"?: string,"description"?: string | null,"end_month"?: number | null,"end_year"?: number | null,"id"?: string,"is_ongoing"?: boolean,"project_budget"?: number | null,"project_images"?: (string)[] | null,"project_location"?: string | null,"project_title"?: string,"project_type"?: string,"start_month"?: number,"start_year"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"contractor_reviews": {
                  Row: {
                    "contractor_id": string | null,"created_at": string,"feedback": string | null,"homeowner_id": string | null,"id": string,"project_request_id": string | null,"rating": number
                  }
                  ComputedFields: never
                  Insert: {
                    "contractor_id"?: string | null,"created_at"?: string,"feedback"?: string | null,"homeowner_id"?: string | null,"id"?: string,"project_request_id"?: string | null,"rating": number
                  }
                  Update: {
                    "contractor_id"?: string | null,"created_at"?: string,"feedback"?: string | null,"homeowner_id"?: string | null,"id"?: string,"project_request_id"?: string | null,"rating"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "contractor_reviews_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contractor_reviews_homeowner_id_fkey"
      columns: ["homeowner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contractor_reviews_homeowner_id_public_fkey"
      columns: ["homeowner_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contractor_reviews_project_request_id_fkey"
      columns: ["project_request_id"]
isOneToOne: true
      referencedRelation: "project_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"device_tokens": {
                  Row: {
                    "app_version": string | null,"created_at": string,"last_seen_at": string,"platform": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "app_version"?: string | null,"created_at"?: string,"last_seen_at"?: string,"platform"?: string,"token": string,"user_id": string
                  }
                  Update: {
                    "app_version"?: string | null,"created_at"?: string,"last_seen_at"?: string,"platform"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "device_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"feed_post_comments": {
                  Row: {
                    "author_name": string,"body": string,"contractor_id": string | null,"created_at": string,"id": string,"post_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_name"?: string,"body": string,"contractor_id"?: string | null,"created_at"?: string,"id"?: string,"post_id": string,"user_id"?: string
                  }
                  Update: {
                    "author_name"?: string,"body"?: string,"contractor_id"?: string | null,"created_at"?: string,"id"?: string,"post_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "feed_post_comments_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"feed_post_likes": {
                  Row: {
                    "contractor_id": string | null,"created_at": string,"post_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contractor_id"?: string | null,"created_at"?: string,"post_id": string,"user_id"?: string
                  }
                  Update: {
                    "contractor_id"?: string | null,"created_at"?: string,"post_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "feed_post_likes_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"job_interests": {
                  Row: {
                    "contractor_id": string,"created_at": string,"id": string,"job_id": string,"message": string | null,"responded_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contractor_id": string,"created_at"?: string,"id"?: string,"job_id": string,"message"?: string | null,"responded_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "contractor_id"?: string,"created_at"?: string,"id"?: string,"job_id"?: string,"message"?: string | null,"responded_at"?: string | null,"status"?: string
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
                },"job_posts": {
                  Row: {
                    "budget_range": string | null,"city": string,"created_at": string,"description": string | null,"homeowner_id": string | null,"homeowner_name": string | null,"homeowner_phone": string | null,"id": string,"interested_count": number | null,"post_type": string | null,"status": string | null,"title": string,"trade_needed": string,"updated_at": string,"urgency": string | null,"user_id": string | null,"visibility": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_range"?: string | null,"city"?: string,"created_at"?: string,"description"?: string | null,"homeowner_id"?: string | null,"homeowner_name"?: string | null,"homeowner_phone"?: string | null,"id"?: string,"interested_count"?: number | null,"post_type"?: string | null,"status"?: string | null,"title"?: string,"trade_needed"?: string,"updated_at"?: string,"urgency"?: string | null,"user_id"?: string | null,"visibility"?: string | null
                  }
                  Update: {
                    "budget_range"?: string | null,"city"?: string,"created_at"?: string,"description"?: string | null,"homeowner_id"?: string | null,"homeowner_name"?: string | null,"homeowner_phone"?: string | null,"id"?: string,"interested_count"?: number | null,"post_type"?: string | null,"status"?: string | null,"title"?: string,"trade_needed"?: string,"updated_at"?: string,"urgency"?: string | null,"user_id"?: string | null,"visibility"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"data": Json | null,"id": string,"is_read": boolean,"link": string | null,"message": string,"title": string,"type": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data"?: Json | null,"id"?: string,"is_read"?: boolean,"link"?: string | null,"message": string,"title": string,"type"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"data"?: Json | null,"id"?: string,"is_read"?: boolean,"link"?: string | null,"message"?: string,"title"?: string,"type"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"profile_views": {
                  Row: {
                    "created_at": string,"id": string,"target_id": string,"target_type": string,"target_user_id": string | null,"viewer_id": string | null,"viewer_location": string | null,"viewer_name": string | null,"viewer_role": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"target_id": string,"target_type"?: string,"target_user_id"?: string | null,"viewer_id"?: string | null,"viewer_location"?: string | null,"viewer_name"?: string | null,"viewer_role"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"target_id"?: string,"target_type"?: string,"target_user_id"?: string | null,"viewer_id"?: string | null,"viewer_location"?: string | null,"viewer_name"?: string | null,"viewer_role"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"budget_range": string | null,"created_at": string,"email": string | null,"full_name": string,"id": string,"is_blocked": boolean,"is_suspicious": boolean,"location": string | null,"phone": string | null,"project_type": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"budget_range"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string,"id": string,"is_blocked"?: boolean,"is_suspicious"?: boolean,"location"?: string | null,"phone"?: string | null,"project_type"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"budget_range"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"is_blocked"?: boolean,"is_suspicious"?: boolean,"location"?: string | null,"phone"?: string | null,"project_type"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"project_requests": {
                  Row: {
                    "contractor_id": string,"created_at": string,"customer_email": string | null,"customer_name": string | null,"customer_phone": string | null,"description": string | null,"end_date": string | null,"homeowner_id": string | null,"id": string,"price_estimate": number | null,"start_date": string | null,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contractor_id": string,"created_at"?: string,"customer_email"?: string | null,"customer_name"?: string | null,"customer_phone"?: string | null,"description"?: string | null,"end_date"?: string | null,"homeowner_id"?: string | null,"id"?: string,"price_estimate"?: number | null,"start_date"?: string | null,"status": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "contractor_id"?: string,"created_at"?: string,"customer_email"?: string | null,"customer_name"?: string | null,"customer_phone"?: string | null,"description"?: string | null,"end_date"?: string | null,"homeowner_id"?: string | null,"id"?: string,"price_estimate"?: number | null,"start_date"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_requests_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_requests_homeowner_id_fkey"
      columns: ["homeowner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_requests_homeowner_id_public_fkey"
      columns: ["homeowner_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"public_profiles": {
                  Row: {
                    "avatar_url": string,"created_at": string,"full_name": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string,"created_at"?: string,"full_name"?: string,"id": string
                  }
                  Update: {
                    "avatar_url"?: string,"created_at"?: string,"full_name"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "public_profiles_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_items": {
                  Row: {
                    "created_at": string,"item_id": string,"item_type": string,"snapshot": Json | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"item_id": string,"item_type": string,"snapshot"?: Json | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"item_id"?: string,"item_type"?: string,"snapshot"?: Json | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_items_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_materials": {
                  Row: {
                    "category": string | null,"created_at": string,"id": string,"is_out_of_stock": boolean | null,"name": string,"supplier_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"created_at"?: string,"id"?: string,"is_out_of_stock"?: boolean | null,"name": string,"supplier_id": string,"updated_at"?: string
                  }
                  Update: {
                    "category"?: string | null,"created_at"?: string,"id"?: string,"is_out_of_stock"?: boolean | null,"name"?: string,"supplier_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_materials_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "supplier_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_orders": {
                  Row: {
                    "created_at": string,"customer_id": string,"delivery_address": string | null,"id": string,"product_id": string,"quantity": number,"status": string,"supplier_id": string,"total_price": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": string,"delivery_address"?: string | null,"id"?: string,"product_id": string,"quantity"?: number,"status": string,"supplier_id": string,"total_price": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string,"delivery_address"?: string | null,"id"?: string,"product_id"?: string,"quantity"?: number,"status"?: string,"supplier_id"?: string,"total_price"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "supplier_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_orders_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "supplier_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_products": {
                  Row: {
                    "category": string,"created_at": string,"description": string | null,"id": string,"image_url": string | null,"in_stock": boolean | null,"name": string,"price": number,"supplier_id": string,"unit": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"created_at"?: string,"description"?: string | null,"id"?: string,"image_url"?: string | null,"in_stock"?: boolean | null,"name": string,"price"?: number,"supplier_id": string,"unit"?: string,"updated_at"?: string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"image_url"?: string | null,"in_stock"?: boolean | null,"name"?: string,"price"?: number,"supplier_id"?: string,"unit"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_products_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "supplier_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_profiles": {
                  Row: {
                    "approval_status": string,"areas_served": (string)[] | null,"bio": string | null,"business_name": string,"business_photo_url": string | null,"created_at": string,"delivery_time": string | null,"display_photo_url": string | null,"id": string,"is_verified": boolean | null,"location": string | null,"logo_url": string | null,"onboarding_completed": boolean | null,"phone": string | null,"portfolio_images": (string)[] | null,"updated_at": string,"user_id": string,"verification_docs_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_status"?: string,"areas_served"?: (string)[] | null,"bio"?: string | null,"business_name"?: string,"business_photo_url"?: string | null,"created_at"?: string,"delivery_time"?: string | null,"display_photo_url"?: string | null,"id"?: string,"is_verified"?: boolean | null,"location"?: string | null,"logo_url"?: string | null,"onboarding_completed"?: boolean | null,"phone"?: string | null,"portfolio_images"?: (string)[] | null,"updated_at"?: string,"user_id": string,"verification_docs_url"?: string | null
                  }
                  Update: {
                    "approval_status"?: string,"areas_served"?: (string)[] | null,"bio"?: string | null,"business_name"?: string,"business_photo_url"?: string | null,"created_at"?: string,"delivery_time"?: string | null,"display_photo_url"?: string | null,"id"?: string,"is_verified"?: boolean | null,"location"?: string | null,"logo_url"?: string | null,"onboarding_completed"?: boolean | null,"phone"?: string | null,"portfolio_images"?: (string)[] | null,"updated_at"?: string,"user_id"?: string,"verification_docs_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_profiles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_profiles_user_id_public_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_requests": {
                  Row: {
                    "created_at": string,"customer_email": string | null,"customer_id": string | null,"customer_name": string | null,"customer_phone": string | null,"id": string,"message": string | null,"status": string | null,"supplier_id": string,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_email"?: string | null,"customer_id"?: string | null,"customer_name"?: string | null,"customer_phone"?: string | null,"id"?: string,"message"?: string | null,"status"?: string | null,"supplier_id": string,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"customer_email"?: string | null,"customer_id"?: string | null,"customer_name"?: string | null,"customer_phone"?: string | null,"id"?: string,"message"?: string | null,"status"?: string | null,"supplier_id"?: string,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_requests_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "supplier_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_reviews": {
                  Row: {
                    "created_at": string,"feedback": string | null,"homeowner_id": string | null,"id": string,"rating": number,"supplier_id": string | null,"supplier_request_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"feedback"?: string | null,"homeowner_id"?: string | null,"id"?: string,"rating": number,"supplier_id"?: string | null,"supplier_request_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"feedback"?: string | null,"homeowner_id"?: string | null,"id"?: string,"rating"?: number,"supplier_id"?: string | null,"supplier_request_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_reviews_homeowner_id_fkey"
      columns: ["homeowner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_reviews_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "supplier_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_reviews_supplier_request_id_fkey"
      columns: ["supplier_request_id"]
isOneToOne: true
      referencedRelation: "supplier_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"support_tickets": {
                  Row: {
                    "admin_reply": string | null,"category": string | null,"created_at": string,"feature_area": string | null,"id": string,"message": string,"page_url": string | null,"priority": string | null,"status": string,"subject": string,"ticket_number": string | null,"updated_at": string,"user_email": string | null,"user_id": string | null,"user_name": string | null,"user_phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_reply"?: string | null,"category"?: string | null,"created_at"?: string,"feature_area"?: string | null,"id"?: string,"message"?: string,"page_url"?: string | null,"priority"?: string | null,"status"?: string,"subject"?: string,"ticket_number"?: string | null,"updated_at"?: string,"user_email"?: string | null,"user_id"?: string | null,"user_name"?: string | null,"user_phone"?: string | null
                  }
                  Update: {
                    "admin_reply"?: string | null,"category"?: string | null,"created_at"?: string,"feature_area"?: string | null,"id"?: string,"message"?: string,"page_url"?: string | null,"priority"?: string | null,"status"?: string,"subject"?: string,"ticket_number"?: string | null,"updated_at"?: string,"user_email"?: string | null,"user_id"?: string | null,"user_name"?: string | null,"user_phone"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"suspicious_activity_log": {
                  Row: {
                    "activity_type": string,"created_at": string,"description": string | null,"id": string,"ip_address": string | null,"resolved": boolean,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_type": string,"created_at"?: string,"description"?: string | null,"id"?: string,"ip_address"?: string | null,"resolved"?: boolean,"user_id"?: string | null
                  }
                  Update: {
                    "activity_type"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"ip_address"?: string | null,"resolved"?: boolean,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"trust_score_components": {
                  Row: {
                    "calculated_score": number | null,"contractor_id": string,"customer_reviews": number | null,"dispute_penalty": number | null,"id": string,"identity_verification": number | null,"on_time_completion": number | null,"portfolio_quality": number | null,"response_time": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calculated_score"?: number | null,"contractor_id": string,"customer_reviews"?: number | null,"dispute_penalty"?: number | null,"id"?: string,"identity_verification"?: number | null,"on_time_completion"?: number | null,"portfolio_quality"?: number | null,"response_time"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "calculated_score"?: number | null,"contractor_id"?: string,"customer_reviews"?: number | null,"dispute_penalty"?: number | null,"id"?: string,"identity_verification"?: number | null,"on_time_completion"?: number | null,"portfolio_quality"?: number | null,"response_time"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trust_score_components_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: true
      referencedRelation: "contractor_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "id": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Update: {
                    "id"?: string,"role"?: Database["public"]['Enums']["app_role"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"verified_phones": {
                  Row: {
                    "kind": string,"phone": string,"user_id": string,"verified_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "kind": string,"phone": string,"user_id": string,"verified_at"?: string
                  }
                  Update: {
                    "kind"?: string,"phone"?: string,"user_id"?: string,"verified_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "public_contractor_project_experiences": {
                  Row: {
                    "client_name": string | null,"contractor_id": string,"created_at": string,"description": string | null,"end_month": number | null,"end_year": number | null,"id": string,"is_ongoing": boolean,"project_budget": number | null,"project_images": (string)[] | null,"project_location": string | null,"project_title": string,"project_type": string,"start_month": number,"start_year": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                           "client_name"?: string | null,"contractor_id"?: string | null,"created_at"?: string | null,"description"?: string | null,"end_month"?: number | null,"end_year"?: number | null,"id"?: string | null,"is_ongoing"?: boolean | null,"project_budget"?: number | null,"project_images"?: (string)[] | null,"project_location"?: string | null,"project_title"?: string | null,"project_type"?: string | null,"start_month"?: number | null,"start_year"?: number | null,"updated_at"?: string | null
                         }
                        Update: {
                           "client_name"?: string | null,"contractor_id"?: string | null,"created_at"?: string | null,"description"?: string | null,"end_month"?: number | null,"end_year"?: number | null,"id"?: string | null,"is_ongoing"?: boolean | null,"project_budget"?: number | null,"project_images"?: (string)[] | null,"project_location"?: string | null,"project_title"?: string | null,"project_type"?: string | null,"start_month"?: number | null,"start_year"?: number | null,"updated_at"?: string | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "_drop_all_policies":
{ Args: { "_schema": string,"_table": string }; Returns: undefined
                           },
"auth_rate_limit_hit":
{ Args: { "_bucket": string,"_max": number,"_window_seconds": number }; Returns: boolean
                           },
"contractor_follower_count":
{ Args: { "_contractor_id": string }; Returns: number
                           },
"create_notification":
{ Args: { "_data"?: Json,"_link"?: string,"_message": string,"_target": string,"_title": string,"_type": string }; Returns: string
                           },
"delete_user_account":
{ Args: { "target_user_id": string }; Returns: Json
                           },
"export_my_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"feed_post_stats":
{ Args: { "_post_ids": (string)[] }; Returns: {
              "comments_count": number,"liked_by_me": boolean,"likes_count": number,"post_id": string
            }[]
                           },
"get_contractor_contact":
{ Args: { "_contractor_id": string }; Returns: string
                           },
"get_job_contact":
{ Args: { "_job_id": string }; Returns: string
                           },
"get_job_contacts":
{ Args: { "_job_ids": (string)[] }; Returns: {
              "homeowner_phone": string,"job_id": string
            }[]
                           },
"get_my_experience_client_phones":
{ Args: Record<PropertyKey, never>; Returns: {
              "client_phone": string,"id": string
            }[]
                           },
"get_my_supplier_docs_url":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"has_role":
{ Args: { "_role": Database["public"]['Enums']["app_role"],"_user_id": string }; Returns: boolean
                           },
"import_local_user_state":
{ Args: { "_contractor_ids"?: (string)[],"_job_ids"?: (string)[],"_posts"?: Json }; Returns: Json
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_storage_usage":
{ Args: Record<PropertyKey, never>; Returns: {
              "bucket": string,"bytes": number,"files": number,"max_bytes": number,"max_files": number
            }[]
                           },
"register_device_token":
{ Args: { "_app_version"?: string,"_platform"?: string,"_token": string }; Returns: undefined
                           },
"report_client_error":
{ Args: { "_app_version"?: string,"_message": string,"_platform"?: string,"_route"?: string,"_stack"?: string }; Returns: undefined
                           },
"request_account_deletion":
{ Args: { "p_identifier": string,"p_reason"?: string,"p_role"?: string }; Returns: undefined
                           },
"request_ip":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"respond_to_job_interest":
{ Args: { "_accept": boolean,"_contractor_id": string,"_job_id": string }; Returns: string
                           },
"run_app_housekeeping":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"run_housekeeping":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"save_contractor_profile_direct":
{ Args: { "p_areas_served"?: (string)[],"p_avatar_url"?: string,"p_banner_url"?: string,"p_bio"?: string,"p_business_name"?: string,"p_category"?: string,"p_onboarding_completed"?: boolean,"p_portfolio_images"?: (string)[],"p_pricing_max"?: number,"p_pricing_min"?: number,"p_pricing_unit"?: string,"p_reference_contacts"?: Json,"p_years_experience"?: number }; Returns: Json
                           },
"storage_orphans":
{ Args: { "_limit"?: number,"_min_age"?: string }; Returns: {
              "created_at": string,"name": string,"size_bytes": number
            }[]
                           },
"storage_upload_allowed":
{ Args: { "_bucket": string }; Returns: boolean
                           }
          }
          Enums: {
            "app_role": "homeowner"|"contractor"|"admin"|"supplier","contractor_category": "mason"|"carpenter"|"painter"|"electrician"|"plumber"|"interior_designer"|"architect"|"welder"|"tiler"|"roofer"|"general"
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
            "app_role": ["homeowner", "contractor", "admin", "supplier"],"contractor_category": ["mason", "carpenter", "painter", "electrician", "plumber", "interior_designer", "architect", "welder", "tiler", "roofer", "general"]
          }
        }
} as const
