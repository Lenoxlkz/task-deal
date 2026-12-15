# TASK DEAL

**«Haz que cada esfuerzo cuente»** — Plataforma de productividad gamificada: firma contratos contigo mismo, gana XP y créditos virtuales (CR), y canjea recompensas reales.

Construida con **Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui · Supabase (PostgreSQL + Auth + RLS) · Zod · React Hook Form · Recharts**.

---

## 🎮 Cómo funciona

| Moneda | Qué es | De dónde sale | En qué se gasta |
|---|---|---|---|
| **XP** | Experiencia permanente | Contratos e hitos completados | Nada: solo nivel y rango (Novato → Élite) |
| **CR** | Créditos virtuales | Contratos, hitos y bonificación anticipada | Recompensas y reservas en objetivos |

1. **Contratos** — Eliges dificultad (Fácil→Épico); el **servidor** fija la recompensa (10/25/50/90/150 CR + XP). Fecha límite e hitos opcionales.
2. **Bonificación anticipada** — Termina antes de plazo y cobra hasta **+50 %** extra de CR (ventana congelada al aceptar, anti-abuso).
3. **Objetivos** — Reservas CR para metas personales. Lo reservado sale del saldo disponible.
4. **Recompensas** — Tu catálogo personal con precios en CR; aviso cuando ya puedes permitirte algo.
5. **Progresión** — XP acumulada → nivel → rango. Logros por constancia, anticipación y más.

## 🔐 Economía a prueba de manipulación

- **Cero confianza en el cliente**: ninguna cantidad XP/CR viaja desde el navegador; un trigger en BD sobreescribe `base_xp/base_cr` con los valores oficiales.
- **Transacciones atómicas**: cada pago es una única función PostgreSQL (`security definer`) con bloqueos `FOR UPDATE`.
- **Idempotencia estilo Stripe**: misma clave → mismo resultado, sin duplicar pagos.
- **Libro mayor inmutable** con índices únicos anti-duplicación.
- **RLS en todas las tablas**: un usuario jamás ve o toca datos de otro.
- **Configuración económica global** (`economy_settings`): legible por usuarios, modificable solo con service_role.

## 🚀 Despliegue: fork + Vercel + Supabase (gratis, ~10 min)

### 1. Crea el proyecto Supabase
1. [supabase.com](https://supabase.com) → **New project** (plan Free).
2. Espera ~2 min a que quede provisionado.

### 2. Aplica las migraciones
Dashboard Supabase → **SQL Editor** → pega y ejecuta cada archivo de [`supabase/migrations/`](supabase/migrations/) **en orden numérico** (0001→0006). El 0006 (seed) crea la configuración económica y los 8 logros.

### 3. Fork + Vercel
1. **Fork** este repositorio en tu GitHub.
2. [vercel.com](https://vercel.com) → **Add New → Project** → importa tu fork (Next.js se detecta solo).
3. Conecta Supabase con la **integración oficial**: durante el import, *Environment Variables → find integrations → Supabase* (o después en *Settings → Integrations*). Selecciona tu proyecto; `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` se configuran solas en Production/Preview/Development.
4. **Deploy**.

### 4. Configura Auth
Supabase → **Authentication → URL Configuration**:
- **Site URL**: `https://tu-deploy.vercel.app`
- **Redirect URLs**: añade `https://tu-deploy.vercel.app/**` y `http://localhost:3000/**`

En **Authentication → Providers → Email** puedes desactivar *Confirm email* (uso personal).

### 5. Crea tu cuenta
El trigger `handle_new_user` crea perfil + billetera automáticamente. ¡Firma tu primer contrato!

## 💻 Desarrollo local

```bash
git clone https://github.com/TU-USUARIO/task-deal.git
cd task-deal
npm install
cp .env.example .env.local   # URL + anon key de tu Supabase
npm run dev                  # http://localhost:3000
```

### Pruebas (85 en total)

```bash
npm run test:unit         # motor económico, validaciones, errores (43)
npm run test:integration  # PostgreSQL embebido real: RLS, RPC, economía, regresión de seguridad (42)
npm test
```

Los tests de integración arrancan un **PostgreSQL real embebido**, aplican las mismas migraciones y emulan `auth.uid()`.

## 🗂️ Estructura

```
src/
├── app/
│   ├── (auth)/            # login, registro, recuperar, restablecer
│   ├── api/               # Route Handlers (Zod + rate limit + auth)
│   ├── dashboard/         # panel, contratos, objetivos, billetera,
│   │                      # recompensas, progresión, analíticas, config
│   └── page.tsx           # landing pública
├── lib/
│   ├── economy.ts         # espejo TS del motor (solo preview; autoridad = SQL)
│   ├── errors.ts          # ERR_* → mensajes seguros
│   ├── services/          # capa de negocio (toda mutación vía RPC)
│   ├── supabase/          # clients (browser / server / admin)
│   └── validations.ts     # esquemas Zod compartidos
├── proxy.ts               # guardián de sesión (middleware Next 16)
└── components/ui/         # shadcn/ui

supabase/migrations/       # 0001 esquema · 0002 RLS · 0003 triggers
                           # 0004 motor RPC · 0005 analíticas · 0006 seed
tests/                     # unit + integration
```

## ⚙️ Ajustar la economía

Todo vive en la fila 1 de `economy_settings` (edítala con service_role en el SQL Editor): recompensas por dificultad, tramos de bonificación, fórmula de XP (`base + perLevel·(L−1)`) y rangos.

## ⚠️ Limitaciones conocidas

- Sin tiempo real (notificaciones al navegar/refrescar).
- Barrido de vencimientos reactivo (al entrar al dashboard), no por cron.
- Rate limit en memoria (best-effort; la seguridad dura es la BD).
- Interfaz solo en español.
- Avatar por URL (sin upload).

## 📄 Licencia

MIT — hazla tuya.
