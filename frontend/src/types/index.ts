export type Role = 'citizen' | 'admin'

export type Category =
  | 'road_damage'
  | 'garbage_overflow'
  | 'water_leakage'
  | 'drainage_blockage'
  | 'broken_streetlight'
  | 'public_infrastructure'
  | 'pedestrian_safety'
  | 'other'

export type Severity = 'low' | 'medium' | 'high' | 'critical'

export type IncidentStatus =
  | 'submitted'
  | 'investigating'
  | 'awaiting_approval'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected'

export type ApprovalStatus = 'pending' | 'approved' | 'rejected'
export type WorkStatus = 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'

export interface Profile {
  id: string
  full_name: string | null
  email: string | null
  role: Role
}

export interface Incident {
  id: string
  citizen_id: string | null
  citizen_name?: string
  title: string
  description: string
  category: Category
  category_label?: string
  image_url: string | null
  image_signed_url?: string | null
  latitude: number | null
  longitude: number | null
  address: string | null
  additional_info: string | null
  severity: Severity | null
  status: IncidentStatus
  department_id: string | null
  department_name?: string | null
  ai_summary: string | null
  ai_confidence: number | null
  ai_mode: 'gemini' | 'demo' | null
  is_demo_data: boolean
  sla?: {
    target_hours: number
    due_at: string | null
    remaining_hours: number
    is_overdue: boolean
    label: string
    disclaimer: string
  } | null
  created_at: string
  updated_at: string
}

export interface IncidentUpdate {
  id: string
  incident_id: string
  actor_type: 'citizen' | 'admin' | 'agent' | 'system'
  old_status: string | null
  new_status: string | null
  message: string
  image_url?: string | null
  image_signed_url?: string | null
  is_internal: boolean
  created_at: string
}

export interface WorkOrder {
  id: string
  incident_id?: string
  incident_title?: string | null
  incident_address?: string | null
  incident_status?: string | null
  department_id?: string | null
  department_name?: string | null
  team_id?: string | null
  team_name?: string | null
  task_description?: string
  priority: Severity
  approval_status: ApprovalStatus
  work_status: WorkStatus
  rejection_reason?: string | null
  created_by_agent?: boolean
  approved_at?: string | null
  completion_notes?: string | null
  completion_image_url?: string | null
  completion_image_signed_url?: string | null
  completed_at?: string | null
  created_at: string
}

export interface DuplicateMatch {
  id: string
  incident_id: string
  matched_incident_id: string
  similarity_score: number
  distance_meters: number | null
  match_reason: string
  recommendation: string
  review_status: 'pending' | 'confirmed_duplicate' | 'not_duplicate'
  created_at: string
  matched_incident?: {
    id: string
    title: string
    description?: string
    category: string
    category_label: string
    status: string
    severity: string | null
    address: string | null
    latitude?: number | null
    longitude?: number | null
    created_at: string
  }
}

export interface AgentLog {
  id: string
  incident_id: string
  incident_title?: string
  run_id: string
  step_index: number
  tool_name: string
  action: string
  input_data: Record<string, unknown>
  output_data: Record<string, unknown>
  execution_status: 'started' | 'success' | 'error' | 'skipped'
  error_message: string | null
  duration_ms: number | null
  created_at: string
}

export interface AgentRun {
  id: string
  incident_id: string
  mode: 'gemini' | 'demo'
  model: string | null
  status: 'running' | 'completed' | 'partial' | 'failed'
  result: {
    mode?: string
    effective_mode?: 'gemini' | 'demo'
    fallback_used?: boolean
    fallback_reason?: string | null
    summary?: string
    analysis?: {
      extracted_issue?: string
      suggested_category?: string
      main_problem?: string
      relevant_objects?: string[]
      visual_observations?: string[]
      visible_damage_level?: string
      safety_indicators?: string[]
      missing_information?: string[]
      confidence?: number
      uncertainty_explanation?: string
      image_analyzed?: boolean
    }
    severity?: {
      severity: Severity
      score: number
      factors: Array<{ factor: string; points: number; reason: string }>
      indicators_used: string[]
      floor_applied: string | null
      rule_version: string
      explanation: string
      disclaimer: string
    }
    department?: {
      department_id: string | null
      department_name: string | null
      reason: string
      alternative_department_name?: string | null
    }
    teams?: Array<{
      team_id: string
      team_name: string
      availability: string
      service_area: string
      distance_km: number | null
      score: number
      is_demo_data: boolean
    }>
    duplicates_found?: number
    work_order_id?: string | null
    tool_errors?: Array<{ tool: string; error: string }>
  }
  error_message: string | null
  started_at: string
  finished_at: string | null
}

export interface Department {
  id: string
  name: string
  supported_categories: string[]
  description: string | null
  is_active: boolean
  is_demo_data: boolean
  created_at: string
}

export interface Team {
  id: string
  department_id: string
  department_name?: string | null
  team_name: string
  service_area: string | null
  skills: string[]
  availability: 'available' | 'busy' | 'offline'
  description: string | null
  latitude: number | null
  longitude: number | null
  service_radius_km: number
  is_demo_data: boolean
  created_at: string
}

export interface AppNotification {
  id: string
  user_id: string
  incident_id: string | null
  title: string
  message: string
  is_read: boolean
  created_at: string
}

export interface HealthInfo {
  status: string
  service: string
  env: string
  ai_mode: string
  effective_ai_mode: 'demo' | 'gemini'
  gemini_configured: boolean
  supabase_configured: boolean
  data_backend: string
  config_warnings: string[]
}
