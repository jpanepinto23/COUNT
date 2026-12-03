export type WorkoutType =
  | 'push'
  | 'pull'
  | 'legs'
  | 'upper'
  | 'lower'
  | 'full_body'
  | 'cardio'
  | 'hiit'
  | 'custom'

export type VerificationMethod =
  | 'apple_health'
  | 'google_fit'
  | 'gps'
  | 'photo'
  | 'unverified'
  | 'strava'

export type Tier = 'bronze' | 'silver' | 'gold' | 'platinum'

export type RewardType = 'gift_card' | 'discount_code' | 'affiliate_link'

export interface User {
  id: string
  email: string
  name: string
  age?: number
  height?: number
  weight?: number
  created_at: string
  current_streak: number
  longest_streak: number
  lifetime_sessions: number
  tier: Tier
  multiplier: number
  points_balance: number
  points_lifetime_earned: number
  free_unverified_remaining: number
  referral_code?: string
  referred_by?: string | null
  referral_bonus_claimed?: boolean
  referral_count?: number
  avatar_url?: string
  gym_id?: string | null
  trains_with?: 'garmin' | 'strava' | 'apple_watch' | 'fitbit' | 'manual' | 'other' | null
  brand_survey_shown?: boolean
  brand_survey_completed?: boolean
}

export interface Gym {
  id: string
  name: string
  slug: string
  logo_url?: string | null
  created_at?: string
}

export interface Workout {
  id: string
  user_id: string
  type: WorkoutType
  custom_name?: string
  duration_minutes: number
  verification_method: VerificationMethod
  verified: boolean
  heart_rate_avg?: number
  heart_rate_max?: number | null
  distance_meters?: number | null
  duration_seconds?: number | null
  calories?: number
  notes?: string
  photo_url?: string
  created_at: string
  logged_at: string
  points_earned?: number
  total_points_earned?: number
}

export interface Reward {
  id: string
  product_name: string
  brand_name: string
  point_cost: number
  description?: string
  image_url?: string
  is_active: boolean
  is_featured?: boolean
  category: string
  affiliate_url?: string
  is_hot?: boolean
  is_new?: boolean
  retail_value: number
  reward_type?: RewardType
  fulfillment_value?: string
  coming_soon?: boolean
}

export interface Redemption {
  id: string
  user_id: string
  reward_id: string
  points_spent: number
  status: 'pending' | 'fulfilled' | 'cancelled'
  created_at: string
  redeemed_at?: string
  reward?: Reward
}

export interface LeaderboardEntry {
  user_id: string
  month: string
  points_earned_this_month: number
  rank: number
  name: string
  current_streak: number
  tier: Tier
}
