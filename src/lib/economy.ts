/**
 * TASK DEAL — Motor económico (TypeScript, solo lectura/preview)
 * ----------------------------------------------------------------------------
 * ESPEJO de las funciones SQL de la migración 0003 (get_economy_settings,
 * xp_for_next_level, total_xp_for_level, level_from_xp, rank_from_level,
 * diff_multiplier). Se usa para PREVISUALIZAR en la UI; la autoridad real
 * es SIEMPRE la base de datos (migración 0004). Nunca se calculan pagos aquí.
 *
 * Valores por defecto = seed de la migración 0006. Si el administrador cambia
 * la configuración en economy_settings, la UI debe pasarla en el constructor.
 */

import type {
  Difficulty,
  EconomySettings,
  DifficultyReward,
  BonusTier,
  RankDef,
} from './database.types'

/** Configuración por defecto (idéntica al seed 0006). */
export const DEFAULT_ECONOMY: EconomySettings = {
  difficultyRewards: {
    easy: { xp: 20, cr: 10 },
    normal: { xp: 50, cr: 25 },
    hard: { xp: 100, cr: 50 },
    advanced: { xp: 180, cr: 90 },
    epic: { xp: 300, cr: 150 },
  },
  bonusTiers: [
    { minRatio: 0.5, multiplier: 1.5 },
    { minRatio: 0.3, multiplier: 1.3 },
    { minRatio: 0.1, multiplier: 1.1 },
    { minRatio: 0, multiplier: 1.0 },
  ],
  xp: { base: 100, perLevel: 50 },
  ranks: [
    { name: 'Novato', minLevel: 1 },
    { name: 'Operador', minLevel: 6 },
    { name: 'Estratega', minLevel: 11 },
    { name: 'Ejecutivo', minLevel: 21 },
    { name: 'Maestro', minLevel: 36 },
    { name: 'Élite', minLevel: 51 },
  ],
}

const MAX_LEVEL = 500

export class EconomyEngine {
  constructor(private settings: EconomySettings = DEFAULT_ECONOMY) {}

  /** Recompensa oficial (XP, CR) de una dificultad. */
  rewardFor(difficulty: Difficulty): DifficultyReward {
    const r = this.settings.difficultyRewards[difficulty]
    if (!r) throw new Error(`Dificultad desconocida: ${difficulty}`)
    return { ...r }
  }

  /** XP necesaria para pasar de p_level al siguiente: base + perLevel·(L−1). */
  xpForNextLevel(level: number): number {
    const { base, perLevel } = this.settings.xp
    return base + perLevel * Math.max(level - 1, 0)
  }

  /** XP acumulada total para ALCANZAR p_level (nivel 1 = 0 XP). */
  totalXpForLevel(level: number): number {
    const { base, perLevel } = this.settings.xp
    const n = Math.max(level - 1, 0)
    return base * n + (perLevel * n * (level - 2 > 0 ? level - 2 : 0)) / 2
  }

  /** Nivel que corresponde a un total de XP (búsqueda exacta como en SQL). */
  levelFromXp(xpTotal: number): number {
    let level = 1
    while (level < MAX_LEVEL && this.totalXpForLevel(level + 1) <= xpTotal) {
      level += 1
    }
    return level
  }

  /** Rango (título) que corresponde a un nivel. */
  rankFromLevel(level: number): string {
    let rank = this.settings.ranks[0]?.name ?? 'Novato'
    for (const r of this.settings.ranks) {
      if (level >= r.minLevel) rank = r.name
    }
    return rank
  }

  /** Rango inmediatamente superior (para la UI de progresión). */
  nextRank(level: number): RankDef | null {
    const higher = this.settings.ranks
      .filter((r) => r.minLevel > level)
      .sort((a, b) => a.minLevel - b.minLevel)
    return higher[0] ?? null
  }

  /**
   * Multiplicador de bonificación anticipada por ratio de tiempo restante.
   * ratio = (T_límite − T_fin) / (T_límite − T_inicio); tope 1.5×.
   */
  diffMultiplier(ratio: number): number {
    for (const tier of this.settings.bonusTiers) {
      if (Math.max(ratio, 0) >= tier.minRatio) {
        return Math.min(tier.multiplier, 1.5)
      }
    }
    return 1.0
  }

  /** Progresión completa para la UI del perfil. */
  progression(xpTotal: number) {
    const level = this.levelFromXp(xpTotal)
    const xpCurrentBase = this.totalXpForLevel(level)
    const xpNextBase = this.totalXpForLevel(level + 1)
    const xpInLevel = xpTotal - xpCurrentBase
    const xpForNext = this.xpForNextLevel(level)
    return {
      level,
      rank: this.rankFromLevel(level),
      nextRank: this.nextRank(level),
      xpTotal,
      xpInLevel,
      xpForNext,
      xpRemaining: Math.max(xpNextBase - xpTotal, 0),
      progressPct: Math.min(100, Math.round((xpInLevel / xpForNext) * 100)),
    }
  }
}

/** Motor singleton con la configuración por defecto. */
export const economy = new EconomyEngine()

/** Etiquetas en español de cada dificultad (UI). */
export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Fácil',
  normal: 'Normal',
  hard: 'Difícil',
  advanced: 'Avanzado',
  epic: 'Épico',
}

/** Colores asociados a cada dificultad (UI). */
export const DIFFICULTY_COLORS: Record<Difficulty, string> = {
  easy: 'text-emerald-600 dark:text-emerald-400',
  normal: 'text-sky-600 dark:text-sky-400',
  hard: 'text-amber-600 dark:text-amber-400',
  advanced: 'text-orange-600 dark:text-orange-400',
  epic: 'text-purple-600 dark:text-purple-400',
}
