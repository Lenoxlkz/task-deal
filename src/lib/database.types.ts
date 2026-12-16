/**
 * TASK DEAL — Tipos de base de datos (generados a mano desde las migraciones)
 * ----------------------------------------------------------------------------
 * Reflejan exactamente las tablas/enums de supabase/migrations. Row = fila leída;
 * Insert = payload de escritura (los valores económicos los fuerza el servidor).
 */

// -- Enums ---------------------------------------------------------------------

export type Difficulty = 'easy' | 'normal' | 'hard' | 'advanced' | 'epic'
export type ContractStatus =
  | 'draft'
  | 'available'
  | 'in_progress'
  | 'in_review'
  | 'completed'
  | 'expired'
  | 'cancelled'
export type MilestoneStatus = 'pending' | 'completed'
export type GoalStatus = 'active' | 'paused' | 'completed' | 'archived'
export type GoalPriority = 'low' | 'medium' | 'high'
export type RewardStatus = 'available' | 'redeemed' | 'archived'
export type RewardType =
  | 'entertainment'
  | 'shopping'
  | 'experience'
  | 'free_time'
  | 'symbolic'
  | 'custom'
export type TxType =
  | 'contract_reward'
  | 'early_bonus'
  | 'reward_redemption'
  | 'goal_allocation'
  | 'goal_release'
  | 'admin_adjustment'
export type XpSource = 'contract' | 'milestone'
export type NotificationType =
  | 'level_up'
  | 'goal_completed'
  | 'reward_redeemed'
  | 'achievement_unlocked'
  | 'reward_unlocked'
  | 'milestone_completed'
  | 'contract_completed'
  | 'contract_expiring'
  | 'contract_expired'

// -- Filas ---------------------------------------------------------------------

export type Profile = {
  id: string
  username: string
  avatar_url: string | null
  timezone: string
  xp_total: number
  level: number
  notify_deadlines: boolean
  notify_goals: boolean
  notify_rewards: boolean
  notify_milestones: boolean
  notify_level_ups: boolean
  notify_achievements: boolean
  created_at: string
  updated_at: string
}

export type Wallet = {
  id: string
  user_id: string
  available_cr: number
  allocated_cr: number
  updated_at: string
}

export type ContractCategory = {
  id: string
  user_id: string
  name: string
  color: string
  icon: string | null
  created_at: string
}

export type Goal = {
  id: string
  user_id: string
  title: string
  description: string | null
  image_url: string | null
  target_cr: number
  priority: GoalPriority
  status: GoalStatus
  target_date: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

/** goals enriquecida con los créditos activos reservados (vista v_goal_progress). */
export type GoalProgress = Goal & {
  allocated_cr: number
}

export type Contract = {
  id: string
  user_id: string
  title: string
  description: string | null
  category_id: string | null
  difficulty: Difficulty
  base_xp: number
  base_cr: number
  status: ContractStatus
  estimated_minutes: number | null
  start_at: string | null
  deadline_at: string | null
  accepted_at: string | null
  accepted_deadline_at: string | null
  completed_at: string | null
  goal_id: string | null
  archived: boolean
  created_at: string
  updated_at: string
}

export type Milestone = {
  id: string
  user_id: string
  contract_id: string
  title: string
  description: string | null
  status: MilestoneStatus
  reward_xp: number
  reward_cr: number
  position: number
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type GoalAllocation = {
  id: string
  user_id: string
  goal_id: string
  amount_cr: number
  released_cr: number
  created_at: string
}

export type Transaction = {
  id: string
  user_id: string
  wallet_id: string
  type: TxType
  amount_cr: number
  available_after: number
  allocated_after: number
  reference_type: string | null
  reference_id: string | null
  description: string | null
  created_at: string
}

export type XpEvent = {
  id: string
  user_id: string
  amount_xp: number
  source_type: XpSource
  source_id: string
  description: string | null
  created_at: string
}

export type ContractCompletion = {
  id: string
  contract_id: string
  user_id: string
  title_snapshot: string
  difficulty_snapshot: Difficulty
  base_xp_snapshot: number
  base_cr_snapshot: number
  milestone_xp_paid: number
  milestone_cr_paid: number
  bonus_multiplier: number
  bonus_cr: number
  xp_awarded: number
  cr_awarded: number
  was_early: boolean
  accepted_at: string | null
  deadline_at: string | null
  completed_at: string
}

export type Reward = {
  id: string
  user_id: string
  title: string
  description: string | null
  image_url: string | null
  type: RewardType
  cost_cr: number
  status: RewardStatus
  created_at: string
  updated_at: string
}

export type Redemption = {
  id: string
  reward_id: string
  user_id: string
  amount_cr: number
  reward_title_snapshot: string
  redeemed_at: string
}

export type Achievement = {
  id: string
  code: string
  name: string
  description: string
  icon: string
  threshold: number
  sort_order: number
  created_at: string
}

export type UserAchievement = {
  user_id: string
  achievement_id: string
  unlocked_at: string
}

export type Notification = {
  id: string
  user_id: string
  type: NotificationType
  title: string
  body: string | null
  read: boolean
  reference_type: string | null
  reference_id: string | null
  created_at: string
}

export type ContractChange = {
  id: string
  contract_id: string
  user_id: string
  changes: Record<string, { old: unknown; new: unknown }>
  reason: string | null
  created_at: string
}

// -- Vista de actividad (dashboard / historial) --------------------------------

export type ActivityKind =
  | 'contract_completed'
  | 'milestone_completed'
  | 'reward_redeemed'
  | 'goal_completed'
  | 'achievement_unlocked'

export type ActivityItem = {
  user_id: string
  kind: ActivityKind
  title: string
  amount_cr: number | null
  occurred_at: string
}

// -- Configuración económica (economy_settings.settings, seed 0006) ------------

export type DifficultyReward = {
  xp: number
  cr: number
}

export type BonusTier = {
  minRatio: number
  multiplier: number
}

export type RankDef = {
  name: string
  minLevel: number
}

export type EconomySettings = {
  difficultyRewards: Record<Difficulty, DifficultyReward>
  bonusTiers: BonusTier[]
  xp: { base: number; perLevel: number }
  ranks: RankDef[]
}

// -- Respuestas de las RPC del motor (0004/0005) -------------------------------

export type WalletSnapshot = {
  available_cr: number
  allocated_cr: number
}

export type CompleteContractResult = {
  ok: true
  contract_id: string
  xp_awarded: number
  cr_awarded: number
  cr_base: number
  bonus_cr: number
  bonus_multiplier: number
  was_early: boolean
  wallet: WalletSnapshot
  xp_total: number
  level: number
  rank: string
  achievements: string[]
}

export type CompleteMilestoneResult = {
  ok: true
  milestone_id: string
  xp_awarded: number
  cr_awarded: number
  wallet: WalletSnapshot
  xp_total: number
  level: number
  achievements: string[]
}

export type AllocateResult = {
  ok: true
  goal_id: string
  allocated_cr: number
  target_cr: number
  goal_completed: boolean
  wallet: WalletSnapshot
  achievements: string[]
}

export type ReleaseResult = {
  ok: true
  goal_id: string
  released_cr: number
  wallet: WalletSnapshot
}

export type RedeemResult = {
  ok: true
  reward_id: string
  cost_cr: number
  wallet: WalletSnapshot
  achievements: string[]
}

export type MonthlyStat = {
  month: string
  completed: number
  xp: number
  cr_earned: number
  cr_spent: number
}

export type WeeklyXpStat = {
  week_start: string
  xp: number
}

export type DifficultyStat = {
  difficulty: Difficulty
  completed: number
  cr_earned: number
}

// -- Gamificación: cofres y colección --------------------------------------------

export type Rarity = 'comun' | 'raro' | 'epico' | 'legendario'

export type CollectionItem = {
  item_key: string
  name: string
  icon: string
  rarity: Rarity
  sort: number
}

export type UserItem = {
  id: string
  user_id: string
  item_key: string
  rarity: Rarity
  source: string
  acquired_at: string
}

export type ChestStatus = {
  earned: number
  opened: number
  pending: number
  owned: number
  total: number
}

export type ChestOpenResult = {
  item: { item_key: string; name: string; icon: string; rarity: Rarity }
  pending: number
}

// -- Mascotas (migración 0012) ---------------------------------------------------

export type PetSpecies = {
  species_key: string
  name: string
  icon_baby: string
  icon_juvenile: string
  icon_adult: string
  sort: number
}

export type UserPet = {
  id: string
  user_id: string
  species_key: string
  name: string
  adopted_at: string
  fed_at: string | null
  fed_count: number
}

export type PetStage = 'baby' | 'juvenile' | 'adult'

export type PetState = {
  pet: {
    name: string
    species: string
    species_key: string
    adopted_at: string
    fed_at: string | null
    fed_count: number
  } | null
  icons?: { baby: string; juvenile: string; adult: string }
  streak?: number
  stage?: PetStage
  growth?: number
  feed_cost?: number
  can_feed?: boolean
}

export type TopBarState = {
  username: string
  avatar_url: string | null
  available_cr: number
  allocated_cr: number
  unread: number
  notifications: Notification[]
}

export type Analytics = {
  completed: number
  expired: number
  cancelled: number
  active: number
  drafts: number
  archived: number
  accepted: number
  completion_rate: number
  early_completions: number
  estimated_minutes: number
  cr_earned: number
  cr_spent: number
  available_cr: number
  allocated_cr: number
  goals_completed: number
  streak_weeks: number
  level: number
  xp_total: number
  xp_for_next: number
  rank: string
  months: MonthlyStat[]
  weeks: WeeklyXpStat[]
  difficulty: DifficultyStat[]
}

// -- Adaptador Database para supabase-js -----------------------------------------
// (type aliases: las interfaces no extienden Record<string, unknown> y rompen
// la resolución genérica de postgrest-js)

export interface TableDef<T> {
  Row: T
  Insert: Partial<T>
  Update: Partial<T>
  Relationships: never[]
}

export interface ViewDef<T> {
  Row: T
  Relationships: never[]
}

export interface Database {
  public: {
    Tables: {
      profiles: TableDef<Profile>
      wallets: TableDef<Wallet>
      contract_categories: TableDef<ContractCategory>
      goals: TableDef<Goal>
      contracts: TableDef<Contract>
      milestones: TableDef<Milestone>
      goal_allocations: TableDef<GoalAllocation>
      transactions: TableDef<Transaction>
      xp_events: TableDef<XpEvent>
      contract_completions: TableDef<ContractCompletion>
      rewards: TableDef<Reward>
      redemptions: TableDef<Redemption>
      achievements: TableDef<Achievement>
      user_achievements: TableDef<UserAchievement>
      notifications: TableDef<Notification>
      contract_changes: TableDef<ContractChange>
      idempotency_keys: TableDef<{
        key: string
        user_id: string
        operation: string
        result: unknown
        created_at: string
      }>
      economy_settings: TableDef<{
        id: number
        settings: EconomySettings
        updated_at: string
      }>
      collection_items: TableDef<CollectionItem>
      user_items: TableDef<UserItem>
      pet_species: TableDef<PetSpecies>
      user_pets: TableDef<UserPet>
    }
    Views: {
      v_activity: ViewDef<ActivityItem>
      v_goal_progress: ViewDef<GoalProgress>
    }
    Functions: {
      accept_contract: { Args: { p_contract_id: string }; Returns: unknown }
      start_contract: { Args: { p_contract_id: string }; Returns: unknown }
      submit_contract_for_review: { Args: { p_contract_id: string }; Returns: unknown }
      cancel_contract: {
        Args: { p_contract_id: string; p_reason?: string | null }
        Returns: unknown
      }
      reschedule_contract: {
        Args: { p_contract_id: string; p_new_deadline: string; p_reason?: string | null }
        Returns: unknown
      }
      complete_contract: {
        Args: { p_contract_id: string; p_idempotency_key?: string }
        Returns: CompleteContractResult
      }
      complete_milestone: {
        Args: { p_milestone_id: string; p_idempotency_key?: string }
        Returns: CompleteMilestoneResult
      }
      allocate_to_goal: {
        Args: { p_goal_id: string; p_amount_cr: number; p_idempotency_key?: string }
        Returns: AllocateResult
      }
      release_from_goal: {
        Args: { p_goal_id: string; p_amount_cr: number; p_idempotency_key?: string }
        Returns: ReleaseResult
      }
      redeem_reward: {
        Args: { p_reward_id: string; p_idempotency_key?: string }
        Returns: RedeemResult
      }
      mark_expired_contracts: { Args: { p_user?: string | null }; Returns: number }
      notify_expiring_contracts: { Args: { p_user?: string | null }; Returns: number }
      get_analytics: { Args: Record<string, never>; Returns: Analytics }
      get_economy_settings: { Args: Record<string, never>; Returns: EconomySettings }
      chest_status: { Args: Record<string, never>; Returns: ChestStatus }
      open_chest: { Args: { p_idempotency_key?: string }; Returns: ChestOpenResult }
      pet_state: { Args: Record<string, never>; Returns: PetState }
      adopt_pet: { Args: { p_species_key: string; p_name: string }; Returns: { ok?: boolean; error?: string } }
      rename_pet: { Args: { p_name: string }; Returns: { ok?: boolean } }
      feed_pet: { Args: { p_idempotency_key?: string }; Returns: { ok?: boolean; cost?: number } }
      top_bar_state: { Args: Record<string, never>; Returns: TopBarState }
      maintenance_sweep: { Args: Record<string, never>; Returns: number }
    }
  }
}
