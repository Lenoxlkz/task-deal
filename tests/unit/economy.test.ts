/**
 * Pruebas unitarias del motor económico TS (espejo de las funciones SQL).
 * Verifican: curva de XP, niveles, rangos, bonificación anticipada y
 * previsualización de progresión. Si estas pruebas y las de integración
 * coinciden, el espejo SQL↔TS está alineado.
 */
import { describe, expect, it } from 'vitest'
import {
  EconomyEngine,
  DEFAULT_ECONOMY,
  economy,
  DIFFICULTY_LABELS,
} from '@/lib/economy'

describe('EconomyEngine — recompensas por dificultad', () => {
  it('devuelve la recompensa oficial de cada dificultad (seed 0006)', () => {
    const e = new EconomyEngine(DEFAULT_ECONOMY)
    expect(e.rewardFor('easy')).toEqual({ xp: 20, cr: 10 })
    expect(e.rewardFor('normal')).toEqual({ xp: 50, cr: 25 })
    expect(e.rewardFor('hard')).toEqual({ xp: 100, cr: 50 })
    expect(e.rewardFor('advanced')).toEqual({ xp: 180, cr: 90 })
    expect(e.rewardFor('epic')).toEqual({ xp: 300, cr: 150 })
  })

  it('lanza error con dificultad desconocida', () => {
    const e = new EconomyEngine(DEFAULT_ECONOMY)
    // @ts-expect-error prueba de entrada inválida
    expect(() => e.rewardFor('legendary')).toThrow()
  })
})

describe('EconomyEngine — curva de XP', () => {
  const e = new EconomyEngine(DEFAULT_ECONOMY)

  it('XP para el siguiente nivel: base + perLevel·(L−1)', () => {
    // base=100, perLevel=50
    expect(e.xpForNextLevel(1)).toBe(100)
    expect(e.xpForNextLevel(2)).toBe(150)
    expect(e.xpForNextLevel(3)).toBe(200)
    expect(e.xpForNextLevel(10)).toBe(550)
  })

  it('XP total acumulada para alcanzar un nivel (suma de consecutivos)', () => {
    // nivel 1 = 0; nivel 2 = 100; nivel 3 = 100+150 = 250; nivel 4 = 250+200 = 450
    expect(e.totalXpForLevel(1)).toBe(0)
    expect(e.totalXpForLevel(2)).toBe(100)
    expect(e.totalXpForLevel(3)).toBe(250)
    expect(e.totalXpForLevel(4)).toBe(450)
    expect(e.totalXpForLevel(11)).toBe(100 * 10 + 50 * 10 * 9 / 2) // 1000 + 2250 = 3250
  })

  it('levelFromXp es la inversa exacta de totalXpForLevel', () => {
    for (const xp of [0, 99, 100, 249, 250, 449, 450, 3250, 10000]) {
      const level = e.levelFromXp(xp)
      // el nivel alcanzado no requiere más XP del disponible
      expect(e.totalXpForLevel(level)).toBeLessThanOrEqual(xp)
      // el siguiente nivel sí requiere más
      expect(e.totalXpForLevel(level + 1)).toBeGreaterThan(xp)
    }
  })

  it('nivel 1 con 0 XP; frontera exacta sube de nivel', () => {
    expect(e.levelFromXp(0)).toBe(1)
    expect(e.levelFromXp(100)).toBe(2) // exactamente en la frontera
    expect(e.levelFromXp(99)).toBe(1)
  })
})

describe('EconomyEngine — rangos', () => {
  const e = new EconomyEngine(DEFAULT_ECONOMY)

  it('rangos según el nivel (seed 0006)', () => {
    expect(e.rankFromLevel(1)).toBe('Novato')
    expect(e.rankFromLevel(5)).toBe('Novato')
    expect(e.rankFromLevel(6)).toBe('Operador')
    expect(e.rankFromLevel(11)).toBe('Estratega')
    expect(e.rankFromLevel(21)).toBe('Ejecutivo')
    expect(e.rankFromLevel(36)).toBe('Maestro')
    expect(e.rankFromLevel(51)).toBe('Élite')
    expect(e.rankFromLevel(500)).toBe('Élite')
  })

  it('nextRank devuelve el siguiente rango o null en el máximo', () => {
    expect(e.nextRank(1)).toEqual({ name: 'Operador', minLevel: 6 })
    expect(e.nextRank(6)).toEqual({ name: 'Estratega', minLevel: 11 })
    expect(e.nextRank(51)).toBeNull()
  })
})

describe('EconomyEngine — bonificación anticipada', () => {
  const e = new EconomyEngine(DEFAULT_ECONOMY)

  it('tramos del seed: ≥0.5 → 1.5×, ≥0.3 → 1.3×, ≥0.1 → 1.1×, resto 1.0×', () => {
    expect(e.diffMultiplier(0.9)).toBe(1.5)
    expect(e.diffMultiplier(0.5)).toBe(1.5)
    expect(e.diffMultiplier(0.49)).toBe(1.3)
    expect(e.diffMultiplier(0.3)).toBe(1.3)
    expect(e.diffMultiplier(0.29)).toBe(1.1)
    expect(e.diffMultiplier(0.1)).toBe(1.1)
    expect(e.diffMultiplier(0.05)).toBe(1.0)
    expect(e.diffMultiplier(0)).toBe(1.0)
  })

  it('números negativos se tratan como 0 (ya vencido)', () => {
    expect(e.diffMultiplier(-5)).toBe(1.0)
  })

  it('el tope de 1.5× se respeta aunque la configuración diga más', () => {
    const custom = new EconomyEngine({
      ...DEFAULT_ECONOMY,
      bonusTiers: [{ minRatio: 0.5, multiplier: 9 }],
    })
    expect(custom.diffMultiplier(0.9)).toBe(1.5)
  })
})

describe('EconomyEngine — progresión para la UI', () => {
  const e = new EconomyEngine(DEFAULT_ECONOMY)

  it('nivel 1 nuevo usuario', () => {
    const p = e.progression(0)
    expect(p.level).toBe(1)
    expect(p.rank).toBe('Novato')
    expect(p.xpInLevel).toBe(0)
    expect(p.xpForNext).toBe(100)
    expect(p.progressPct).toBe(0)
    expect(p.nextRank?.name).toBe('Operador')
  })

  it('mitad del nivel 2', () => {
    // nivel 2 va de 100 a 250 XP
    const p = e.progression(175)
    expect(p.level).toBe(2)
    expect(p.xpInLevel).toBe(75)
    expect(p.xpForNext).toBe(150)
    expect(p.progressPct).toBe(50)
  })

  it('el porcentaje nunca supera 100', () => {
    const p = e.progression(1_000_000)
    expect(p.progressPct).toBeLessThanOrEqual(100)
  })
})

describe('etiquetas de dificultad', () => {
  it('todas las dificultades tienen etiqueta en español', () => {
    for (const d of ['easy', 'normal', 'hard', 'advanced', 'epic'] as const) {
      expect(DIFFICULTY_LABELS[d].length).toBeGreaterThan(0)
    }
  })
})

describe('singleton economy', () => {
  it('usa la configuración por defecto (misma que el seed)', () => {
    expect(economy.rewardFor('epic')).toEqual({ xp: 300, cr: 150 })
  })
})
