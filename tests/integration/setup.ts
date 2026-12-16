/**
 * TASK DEAL — Harness de pruebas de integración
 * ----------------------------------------------------------------------------
 * Arranca un PostgreSQL embebido real, emula el esquema auth de Supabase
 * (auth.uid() vía request.jwt.claims.sub), aplica migraciones + grants y
 * expone helpers para operar como un usuario concreto (set role authenticated).
 *
 * NO se usan datos simulados: las pruebas ejercitan el SQL real que correrá
 * en Supabase (mismas migraciones, mismos triggers, mismas RPC, mismo RLS).
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import EmbeddedPostgres from 'embedded-postgres'
import pg from 'pg'
import type { Client } from 'pg'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const migrationsDir = join(root, 'supabase', 'migrations')

export interface TestDb {
  superuser: Client
  connectionString: string
  asUser(userId: string): Promise<Client>
  createUser(email: string, username?: string): Promise<string>
  stop(): Promise<void>
}

export async function startTestDb(port: number): Promise<TestDb> {
  const dataDir = mkdtempSync(join(tmpdir(), `taskdeal-test-${port}-`))
  const eg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: false,
  })

  await eg.initialise()
  await eg.start()
  await eg.createDatabase('taskdeal')

  const connectionString = `postgresql://postgres:postgres@127.0.0.1:${port}/taskdeal`
  const superuser = new pg.Client({ connectionString })
  await superuser.connect()

  const files = [
    join(root, 'tests', 'harness', 'auth-stub.sql'),
    join(root, 'tests', 'harness', 'storage-stub.sql'),
    ...readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((f) => join(migrationsDir, f)),
    join(root, 'tests', 'harness', 'grants.sql'),
  ]

  for (const file of files) {
    await superuser.query(readFileSync(file, 'utf8'))
  }

  const userClients: Client[] = []

  async function asUser(userId: string): Promise<Client> {
    const client = new pg.Client({ connectionString })
    await client.connect()
    userClients.push(client)
    await client.query('set role authenticated')
    await client.query("select set_config('request.jwt.claims.sub', $1, false)", [userId])
    await client.query("select set_config('request.jwt.claims.role', 'authenticated', false)")
    return client
  }

  async function createUser(email: string, username?: string): Promise<string> {
    const res = await superuser.query(
      `insert into auth.users (email, raw_user_meta_data)
       values ($1, $2::jsonb) returning id`,
      [email, JSON.stringify(username ? { username } : {})],
    )
    return res.rows[0].id as string
  }

  return {
    superuser,
    connectionString,
    asUser,
    createUser,
    async stop() {
      for (const client of userClients) {
        await client.end().catch(() => {})
      }
      await superuser.end().catch(() => {})
      await eg.stop().catch(() => {})
      try {
        rmSync(dataDir, { recursive: true, force: true })
      } catch {
        /* best effort */
      }
    },
  }
}

/** Extrae el código de error TASK DEAL de un error de Postgres. */
export function errorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  // pg devuelve mensajes tipo: ... ERR_XXX
  const match = message.match(/(ERR_[A-Z_]+)/)
  return match ? match[1] : message.slice(0, 80)
}

/** Ejecuta fn esperando que lance un error con el código indicado. */
export async function expectPgError(fn: () => Promise<unknown>, expected: string) {
  try {
    await fn()
  } catch (error) {
    const code = errorCode(error)
    if (!code.includes(expected)) {
      throw new Error(`Se esperaba ${expected} pero llegó ${code}`)
    }
    return
  }
  throw new Error(`Se esperaba ${expected} pero la operación tuvo éxito`)
}
