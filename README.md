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
Dashboard Supabase → **SQL Editor** → pega y ejecuta cada archivo de [`supabase/migrations/`](supabase/migrations/) **en orden numérico** (0001→0007). El 0006 (seed) crea la configuración económica y los 8 logros; el 0007 crea el bucket de Storage para avatares (PNG, JPG, WebP y GIF animado, máx. 5 MB, carpeta por usuario).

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

### Pruebas (100 en total)

```bash
npm run test:unit         # motor económico, validaciones, errores, avatares (55)
npm run test:integration  # PostgreSQL embebido real: RLS, RPC, economía, regresión de seguridad (45)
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
                           # 0007 Storage de avatares (bucket + políticas)
tests/                     # unit + integration
```

## 🤖 Guía completa para agentes de IA (de cero a producción)

Esta sección es la guía maestra para agentes de IA (Claude, Cursor, Copilot…): un **PROMPT operativo** que los lleva de cero a producción — entorno local, base de datos, Storage de avatares, Vercel y verificación real en cada paso—. Cópiala entera como prompt inicial del agente; también vive como archivo independiente en [`TASK-DEAL-AGENT-GUIDE.md`](TASK-DEAL-AGENT-GUIDE.md).

> **PROMPT operativo: de cero a producción.** Eres un agente de IA con rol de
> ingeniero full-stack sénior. Tu misión: desplegar **TASK DEAL** (plataforma de
> productividad gamificada) de principio a fin — base de datos, Storage de
> avatares, aplicación Next.js y despliegue en Vercel — con verificación real en
> cada paso. Lee esta guía completa antes de ejecutar nada y síguela en orden.

---

### 0. Reglas de oro (innegociables)

1. **Jamás hagas que el usuario pegue secretos en el chat.** Si un paso
   requiere una clave (`service_role`, secret key, contraseña de BD, token de
   acceso), entrégale la URL exacta del dashboard para que la consulte él
   mismo y que la pegue directamente donde corresponde (`.env.local`, consola
   de Vercel o variable de entorno). Tú solo manipulas valores que el usuario
   deposita en archivos/env o que obtienes de los archivos ya subidos.
2. **La anon key y la Project URL NO son secretas**: viajan al navegador por
   diseño (la seguridad real es RLS en la base de datos). Puedes escribirlas en
   `.env.local` o en Vercel sin problema.
3. **`service_role` y secret keys jamás en código cliente**, jamás en el
   bundle, jamás en `NEXT_PUBLIC_*`, jamás en git. En este proyecto solo se
   usan (opcionalmente) en procesos de servidor.
4. **`.env*` está en `.gitignore`** — verifícalo antes del primer commit y no
   lo deshagas nunca. `.env.example` lleva solo marcadores de posición.
5. **No modifiques migraciones ya aplicadas.** Los cambios de BD van SIEMPRE
   en un archivo nuevo `supabase/migrations/<AAAAMMDDHHMMSS>_nombre.sql`.
6. **La base de datos es la autoridad.** Ninguna cantidad XP/CR se calcula en
   el cliente: los contratos, pagos y canjes van por RPC (`security definer`)
   con RLS en todas las tablas. No "arregles" la economía desde el código.
7. **Todo cambio en el proyecto alojado se preview antes**: `db push --dry-run`
   primero, siempre; y antes de aplicar algo, explica en una frase qué va a
   cambiar.
8. **No inventes estados.** Verifica cada fase con el comando/HTTP real y
   muestra el resultado antes de avanzar.

#### Puntos que DEPENDEN del usuario (puntos de parada)

Estas acciones las hace el usuario; cuando llegues a una, **detente y pídela
con instrucciones exactas** (no las intentes automatizar por tu cuenta):

| # | Acción | Dónde la hace el usuario |
|---|--------|--------------------------|
| U1 | Crear la cuenta/proyecto Supabase | [supabase.com](https://supabase.com) → New project (plan Free) |
| U2 | Crear el token de acceso personal (CLI) | [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens) → Generate new token → se copia `sbp_…` |
| U3 | Copiar las claves del proyecto | [Dashboard → Settings → API](https://supabase.com/dashboard/project/_/settings/api-keys) (URL + anon key) |
| U4 | Resetear la contraseña de BD (solo si el CLI la pide) | [Dashboard → Database settings](https://supabase.com/dashboard/project/_/database/settings) |
| U5 | Crear la cuenta de Vercel e importar el repo | [vercel.com](https://vercel.com) → Add New → Project |
| U6 | Configurar variables de entorno en Vercel | Vercel → Project → Settings → Environment Variables |

---

### 1. Qué es TASK DEAL (contexto en 60 segundos)

Plataforma web de productividad gamificada: el usuario firma **contratos**
consigo mismo (tareas con dificultad y fecha límite), gana **XP** (nivel y
rango) y **CR** (créditos virtuales), reserva CR en **objetivos** personales y
canjea **recompensas** definidas por él mismo. Economía 100 % virtual,
modelo individual, interfaz en español.

**Stack**: Next.js 16 (App Router, Turbopack) · React 19 · TypeScript ·
Tailwind CSS 4 + shadcn/ui · Supabase (PostgreSQL + Auth + RLS + Storage) ·
Zod · React Hook Form · Recharts · Vitest.

**Reglas de la economía (no renegociables)**: recompensas fijadas por el
servidor (10/25/50/90/150 CR + XP según dificultad), bonificación anticipada
hasta +50 % (ventana congelada al aceptar), transacciones atómicas con
bloqueos `FOR UPDATE`, libro mayor inmutable, idempotencia estilo Stripe,
`economy_settings` legible por todos y editable solo con service_role.

**Servicios que usa en producción**: Database (Postgres), Auth, **Storage**
(avatares). Realtime y Edge Functions NO se usan en el MVP.

---

### 2. Estructura del repositorio (mapa rápido)

```
task-deal/
├── src/
│   ├── app/
│   │   ├── (auth)/            # login, registro, recuperar, restablecer
│   │   ├── api/               # Route Handlers (Zod + rate limit + sesión)
│   │   ├── dashboard/         # panel, contratos, objetivos, billetera,
│   │   │                      # recompensas, progresión, analíticas, config
│   │   └── page.tsx           # landing pública
│   ├── lib/
│   │   ├── avatar.ts          # avatares: magic bytes, rutas y URLs CDN
│   │   ├── economy.ts         # espejo TS del motor (la autoridad es SQL)
│   │   ├── errors.ts          # ERR_* → mensajes seguros al usuario
│   │   ├── services/          # capa de negocio (toda mutación vía RPC)
│   │   ├── supabase/          # clients: browser.ts / clients.ts (server)
│   │   └── validations.ts     # esquemas Zod compartidos cliente+servidor
│   ├── proxy.ts               # guardián de sesión (middleware Next 16)
│   └── components/ui/          # shadcn/ui
├── supabase/
│   ├── migrations/            # 0001 esquema · 0002 RLS · 0003 triggers
│   │                          # 0004 motor RPC · 0005 analíticas · 0006 seed
│   │                          # 0007 bucket de avatares (Storage + políticas)
│   └── config.jsonc           # SOLO desarrollo local (no afecta a hosted)
├── tests/
│   ├── unit/                  # 55 tests (motor, validaciones, avatares…)
│   ├── integration/           # 45 tests: PG embebido real, RLS, RPC
│   └── harness/               # stubs de auth y storage para el harness
├── scripts/validate-migrations.mjs  # aplica todas las migraciones en PG embebido
└── .env.example               # plantilla de variables (sin valores)
```

Comandos: `npm run dev` · `npm run build` · `npm run lint` ·
`npm run test:unit` · `npm run test:integration` · `npm test` ·
`npm run db:validate`.

---

### FASE 0 — Entorno local (sin claves)

```bash
git clone <repo> && cd task-deal
npm install
npm run test:unit && npm run test:integration   # 55 + 45 en verde = base sana
npm run build                                   # compila sin .env.local
```

Los tests de integración arrancan un **PostgreSQL real embebido**, aplican las
7 migraciones y emulan `auth.uid()` y `storage.foldername()` (stubs en
`tests/harness/`). Si algo falla aquí, el problema es del código, no de la
nube: arréglalo antes de continuar.

**Crear `.env.local`** (copia de `.env.example`): déjalo con huecos vacíos;
el usuario rellenará los valores en la FASE 1. Nunca lo leas en voz alta ni
lo muestres por pantalla.

```bash
cp .env.example .env.local
```

---

### FASE 1 — Proyecto Supabase **[U1, U2, U3: usuario]**

1. Pide al usuario (U1) que cree el proyecto en
   [supabase.com](https://supabase.com) → **New project**, plan **Free**,
   región cercana, y que te diga el **nombre** (o el `project ref` de 20
   caracteres que aparece en la URL del dashboard).
2. Pide al usuario (U3) que copie de
   `https://supabase.com/dashboard/project/<REF>/settings/api-keys`:
   - **Project URL** (`https://<REF>.supabase.co`) → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon / public key** (`eyJ…`) → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   y que las pegue en `.env.local`. Ambas son públicas: no hay riesgo.
3. (Opcional, para CLI) Pide al usuario (U2) que genere un **token de acceso
   personal** en
   [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens)
   y que lo guarde en un archivo que te indique (nunca en el chat). Se usa
   como `SUPABASE_ACCESS_TOKEN`. *Si prefiere no usar CLI, existe la vía
   alternativa del SQL Editor (FASE 2B).*

**Criterio de salida**: `npm run dev` con `.env.local` relleno carga
`http://localhost:3000` sin errores de variables de entorno.

---

### FASE 2 — Base de datos: aplicar las migraciones

Hay dos vías. **A (recomendada)** con CLI; **B** sin CLI vía dashboard.

#### 2A. Vía CLI directa (recomendada)

> Regla: **cambios al proyecto alojado SIEMPRE con dry-run primero.**

```bash
cd task-deal
export SUPABASE_ACCESS_TOKEN="$(awk '/^sbp_/{print; exit}' <archivo-del-token>)"

npx supabase link --project-ref <REF>
npx supabase migration list --remote      # comparar local vs remoto
```

**Leer bien la tabla de `migration list --remote`** antes de decidir:

| Situación | Qué significa | Qué hacer |
|---|---|---|
| Remote vacío y base vacía | Proyecto nuevo | `db push` normal (punto 3) |
| Remote vacío pero la base YA tiene tablas | Las migraciones se aplicaron fuera del CLI (p. ej. pegadas en el SQL Editor) | **Reconciliar primero** (punto 2), luego push |
| Remote con versiones aplicadas | Historial sano | `db push` de lo que falte |

2. **Reconciliar historial** (solo si hay tablas sin historial). Verifica
   primero qué hay aplicado en la base (nº de tablas/políticas vs. migraciones
   locales) y marca como aplicadas **exactamente** las versiones que
   correspondan al estado real:

   ```bash
   # SINTAXIS CLI 3.6+: las versiones van como ARGUMENTOS POSICIONALES
   # (el flag --version ya NO existe) y SIEMPRE con --remote y --yes
   npx supabase migration repair --remote --status applied 20261215000001 20261215000002 --yes
   ```

   *Trampa frecuente:* `migration repair` sin `--remote` apunta al stack local
   y parece "funcionar" (exit 0) sin hacer nada. Siempre `--remote`.

3. **Aplicar**:

   ```bash
   npx supabase db push --remote --dry-run   # PREVIEW: leer qué aplicará
   npx supabase db push --remote --yes
   npx supabase migration list --remote      # todo en verde
   ```

#### 2B. Vía alternativa sin CLI (SQL Editor)

Si no hay token: el usuario abre
`https://supabase.com/dashboard/project/<REF>/sql/new` y ejecuta el contenido
de cada archivo de `supabase/migrations/` **en orden numérico 0001→0007**.
Aviso importante: esta vía no deja historial de migraciones; si más adelante
se usa el CLI, hará falta reconciliar (2A punto 2).

#### Verificación de la FASE 2 (obligatoria)

- `economy_settings` tiene 1 fila y `achievements` tiene 8 filas (seed 0006).
- `storage.buckets` contiene `avatars` con `public=true`,
  `file_size_limit=5242880` y `allowed_mime_types = {png, jpeg, webp, gif}`.
- Las RPC del motor (`accept_contract`, `complete_contract`, `redeem_reward`…)
  responden; los helpers internos (`apply_wallet_tx`, `apply_xp`,
  `notify_user`, `get_economy_settings`…) **no** son ejecutables por
  `anon`/`authenticated` (revoke de 0003/0004).

---

### FASE 3 — Storage de avatares: diseño y por qué funciona

La migración 0007 configura todo el servicio. Como agente debes entenderlo
para verificarlo y para no romperlo al extenderlo:

- **Bucket público `avatars`**: se sirve por CDN con la forma
  `https://<REF>.supabase.co/storage/v1/object/public/avatars/<uid>/avatar-<ts>.png`.
  El timestamp en el nombre hace que cada avatar nuevo sea una **URL nueva**
  → sin problemas de caché del CDN/navegador.
- **Límites a nivel de bucket** (los aplica el propio servicio en cada
  subida): máx. **5 MB** y MIME `image/png, image/jpeg, image/webp,
  image/gif`. El GIF animado se conserva íntegro: **NO se usan image
  transformations** (renderizarían solo el primer frame del GIF).
- **RLS en `storage.objects`**:
  - `avatars_public_read` (SELECT, public): cualquiera puede ver.
  - `avatars_owner_insert/update/delete` (authenticated): solo dentro de la
    carpeta `{auth.uid()}/…` de uno mismo. Un usuario NO puede escribir ni
    borrar en la carpeta de otro.
- **Defensa en profundidad en la app** (`src/lib/avatar.ts`):
  1. El cliente valida tamaño y **firma binaria real** (magic bytes) de
     PNG/JPEG/GIF/WebP antes de subir — un `.exe` renombrado a `.png` no pasa.
  2. El MIME de la subida se toma de la firma detectada, no de lo que declara
     el navegador.
  3. El bucket vuelve a aplicar sus propios límites.
- **Ciclo de vida**: al reemplazar el avatar, la app borra el objeto anterior
  (solo si era un avatar gestionado del mismo usuario) tras guardar el
  perfil; los avatares externos por URL nunca se tocan.

**Verificación E2E real (hazla tú, sin datos simulados):** crea un usuario de
prueba vía Admin API (`/auth/v1/admin/users` con service_role), inicia sesión
con su JWT y comprueba contra Storage:

1. `POST /storage/v1/object/avatars/<su-uid>/test.png` → **200**.
2. `GET /storage/v1/object/public/avatars/<su-uid>/test.png` sin sesión →
   **200** y bytes PNG.
3. Subir a carpeta ajena → bloqueado por RLS
   (*ojo: storage-api a veces lo envuelve como HTTP 400 con
   `statusCode:"403"` / `"new row violates row-level security policy"` en el
   cuerpo — el bloqueo es el texto, no el código HTTP*).
4. Subir `text/plain` → **400** rechazado por el bucket.
5. Limpieza total: borra el objeto y el usuario de prueba (el perfil cae en
   cascada por FK `on delete cascade`).

*(Referencia viva: el script `e2e_avatar_test.py` usado para validar el
proyecto oficial implementa exactamente estos 5 puntos.)*

---

### FASE 4 — Vercel **[U5, U6: usuario]**

1. (U5) El usuario hace **fork del repo** en su GitHub y en
   [vercel.com](https://vercel.com) → **Add New → Project** importa el fork.
   Vercel detecta Next.js solo; no hay que tocar ajustes de build.
2. (U6) Variables de entorno. Cualquiera de estas dos vías (la 4a es la más
   cómoda):
   - **4a. Integración oficial Supabase**: en el import (o en
     *Settings → Integrations*) conecta Supabase y selecciona el proyecto;
     `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` se crean
     solas en los tres entornos.
   - **4b. Manual**: en *Settings → Environment Variables* añade
     `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     (Production + Preview + Development). Recuerda: son valores públicos.
   - `SUPABASE_SERVICE_ROLE_KEY` **no es necesaria** para el despliegue
     (solo para procesos internos de servidor); si algún día se añade,
     NUNCA con el prefijo `NEXT_PUBLIC_`.
3. **Deploy** y espera el build verde. La URL final es
   `https://<proyecto>.vercel.app` (el usuario puede poner dominio propio en
   *Settings → Domains*).

**Criterio de salida**: el build en Vercel compila sin variables faltantes y
la landing carga en la URL de producción.

---

### FASE 5 — Auth: URLs de redirección (post-deploy)

El usuario ajusta en Supabase → **Authentication → URL Configuration**
(`/dashboard/project/<REF>/auth/url-configuration`):

- **Site URL**: `https://<proyecto>.vercel.app`
- **Redirect URLs**: `https://<proyecto>.vercel.app/**` y
  `http://localhost:3000/**`

En *Authentication → Providers → Email*, para uso personal, se puede
desactivar *Confirm email* (si queda activo, el usuario debe poder recibir
el correo de confirmación). El registro de cada usuario nuevo genera perfil +
billetera automáticamente (trigger `handle_new_user`).

---

### FASE 6 — Checklist de verificación en producción

Ejecútala en orden y NO des por buena la fase sin cada casilla:

| # | Prueba | Resultado esperado |
|---|--------|--------------------|
| 1 | Abrir la URL de producción | Landing carga, sin errores de consola |
| 2 | Registro de usuario | Redirige al dashboard; el perfil y la billetera existen (0 CR, nivel 1) |
| 3 | Login tras cerrar sesión | Vuelve a entrar sin recuperar contraseña |
| 4 | Crear contrato (dificultad normal, con fecha límite futura) | Aparece como disponible; recompensa = 25 CR + XP (no editable desde el cliente) |
| 5 | Aceptar → iniciar → completar el contrato | CR y XP suben; notificaciones y transacciones en `wallets`/`transactions` |
| 6 | Crear objetivo y reservar CR | El disponible baja y el reservado sube; liberar devuelve el CR |
| 7 | Crear recompensa y canjear | El CR baja exactamente el precio; el canje queda en el historial |
| 8 | **Avatar PNG**: subirlo en Configuración | Preview visible al instante; al guardar, aparece en la barra superior |
| 9 | **Avatar GIF animado**: subirlo | Se ve ANIMADO en la barra superior (sirve el original por CDN) |
| 10 | URL pública del avatar | `https://<REF>.supabase.co/storage/v1/object/public/avatars/…` abre en pestaña nueva sin sesión |
| 11 | Reemplazar avatar | El objeto anterior se borra del bucket; el nuevo tiene URL distinta |
| 12 | Archivo de 6 MB / un `.txt` renombrado / un `.png` falso | Rechazados con mensaje claro (límite 5 MB, MIME, firma binaria) |
| 13 | Analíticas | Gráficas con datos de los pasos 4-7 |
| 14 | RLS cruzado (opcional con 2 cuentas) | Ninguna cuenta ve contratos/wallet de la otra |

Errores comunes y su cura:

| Síntoma | Causa | Solución |
|---|---|---|
| "Faltan NEXT_PUBLIC_SUPABASE_URL…" | `.env.local` vacío / faltan vars en Vercel | FASE 1 / FASE 4 paso 2 |
| Registro entra pero no hay perfil/billetera | Migraciones 0003+ sin aplicar | FASE 2 de nuevo |
| `duplicate key … policies` al aplicar migración | Ya estaban aplicadas sin historial | Reconciliar (FASE 2A-2) |
| Avatar no sube: 403/RLS | Falta 0007 o el usuario no está autenticado | Verificar `storage.buckets` y políticas |
| Avatar se ve gris/roto en producción | Auth URLs sin configurar o cache del navegador | FASE 5 + recarga forzada (URL nueva por timestamp) |
| El GIF se ve congelado | Alguien activó image transformations | Desactivarlas: servir el original |
| `migration repair` "no hace nada" | Sin `--remote` (apunta al local) | Añadir `--remote` y versiones posicionales |

---

### FASE 7 — Mantenimiento posterior

**Añadir un cambio de BD** (flujo invariable):

```bash
npx supabase migration new <nombre>       # crea supabase/migrations/<ts>_<nombre>.sql
# …edita el archivo…
npm run db:validate                        # lo prueba en PG embebido + stubs
npm run test:unit && npm run test:integration
npx supabase db push --remote --dry-run   # preview
npx supabase db push --remote --yes       # aplicar
```

Si el proyecto alojado se desincroniza de nuevo (p. ej. alguien pegó SQL a
mano), reconcilia con `migration repair --remote --status applied <versiones>`
(FASE 2A-2) antes de pushear nada nuevo.

**Ajustar la economía**: fila 1 de `economy_settings` (recompensas por
dificultad, tramos de bonificación, fórmula XP `base + perLevel·(L−1)`,
rangos). Editable solo con service_role (SQL Editor). La API la lee en vivo:
no hace falta redeploy.

**Notas de arquitectura que el agente debe respetar al tocar código**:

- Toda mutación económica pasa por las RPC de `0004_engine.sql`
  (`accept/start/complete_contract`, `redeem_reward`, `allocate_to_goal`…);
  el código TS nunca hace `update` de saldos, XP o estados de contrato.
- `xp_total`/`level` de `profiles` están protegidos por trigger: solo las RPC
  (`td.system_op`) pueden tocarlos.
- Los límites duros del avatar viven en el bucket (0007) Y en
  `src/lib/avatar.ts`: si cambias uno, cambia el otro en el mismo commit.
- Las validaciones de entrada viven UNA vez en `src/lib/validations.ts`
  (Zod, compartidas cliente y servidor).

---

### Apéndice — Chuleta de comandos

```bash
# Supabase CLI (v3.6+, siempre desde la raíz del repo)
export SUPABASE_ACCESS_TOKEN="$(awk '/^sbp_/{print; exit}' <archivo>)"
npx supabase link --project-ref <REF>
npx supabase migration list --remote
npx supabase migration repair --remote --status applied <v1> <v2> --yes
npx supabase db push --remote --dry-run
npx supabase db push --remote --yes

# Calidad (todas deben estar en verde antes de cualquier despliegue)
npm run db:validate          # 7 migraciones en PG embebido + checks
npm run test:unit           # 55
npm run test:integration    # 45
npm run lint
npm run build
```

URLs útiles del usuario:
- Claves del proyecto: `https://supabase.com/dashboard/project/<REF>/settings/api-keys`
- Token de acceso (CLI): `https://supabase.com/dashboard/account/tokens`
- Contraseña BD: `https://supabase.com/dashboard/project/<REF>/database/settings`
- Auth URLs: `https://supabase.com/dashboard/project/<REF>/auth/url-configuration`
- SQL Editor: `https://supabase.com/dashboard/project/<REF>/sql/new`

**Recuerda al terminar**: resume en dos líneas qué quedó hecho, con qué URL
queda en producción, y qué quedó pendiente del lado del usuario (si algo).
Nunca reportes como completado algo que no verificaste con un comando real.

## ⚙️ Ajustar la economía

Todo vive en la fila 1 de `economy_settings` (edítala con service_role en el SQL Editor): recompensas por dificultad, tramos de bonificación, fórmula de XP (`base + perLevel·(L−1)`) y rangos.

## ⚠️ Limitaciones conocidas

- Sin tiempo real (notificaciones al navegar/refrescar).
- Barrido de vencimientos reactivo (al entrar al dashboard), no por cron.
- Rate limit en memoria (best-effort; la seguridad dura es la BD).
- Interfaz solo en español.
- Avatares sin reescalado en servidor: se sirve el archivo original por CDN
  (necesario para conservar los GIF animados).

## 📄 Licencia

MIT — hazla tuya.
