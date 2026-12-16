/**
 * TASK DEAL — Validador de migraciones
 * ----------------------------------------------------------------------------
 * Arranca un PostgreSQL embebido, emula el esquema auth de Supabase
 * (tests/harness/auth-stub.sql) y aplica todas las migraciones en orden.
 * Falla en el primer error SQL con el contexto exacto.
 *
 * Uso: node scripts/validate-migrations.mjs
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import EmbeddedPostgres from 'embedded-postgres'
import pg from 'pg'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const migrationsDir = join(root, 'supabase', 'migrations')
const harnessFiles = [
  ['harness (auth stub)', join(root, 'tests', 'harness', 'auth-stub.sql')],
  ['harness (storage stub)', join(root, 'tests', 'harness', 'storage-stub.sql')],
]

const PORT = 5434
const dataDir = mkdtempSync(join(tmpdir(), 'taskdeal-validate-'))

const eg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'postgres',
  password: 'postgres',
  port: PORT,
  persistent: false,
})

async function run() {
  console.log('Iniciando PostgreSQL embebido en el puerto', PORT)
  await eg.initialise()
  await eg.start()
  await eg.createDatabase('taskdeal')

  const client = new pg.Client({
    connectionString: `postgresql://postgres:postgres@127.0.0.1:${PORT}/taskdeal`,
  })
  await client.connect()

  const sections = [
    ...harnessFiles,
    ...readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((f) => [f, join(migrationsDir, f)]),
  ]

  try {
    for (const [name, file] of sections) {
      const sql = readFileSync(file, 'utf8')
      try {
        await client.query(sql)
        console.log('OK  ', name)
      } catch (error) {
        console.error('FALLO', name)
        console.error(error.message)
        process.exitCode = 1
        return
      }
    }

    // Comprobaciones rápidas de estructura
    const checks = [
      ['tablas creadas', `select count(*) from information_schema.tables where table_schema = 'public'`],
      ['funciones creadas', `select count(*) from information_schema.routines where routine_schema = 'public' and routine_type = 'FUNCTION'`],
      ['logros sembrados', `select count(*) from public.achievements`],
      ['config económica', `select settings -> 'xp' ->> 'base' from public.economy_settings`],
      ['bucket avatars', `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars'`],
    ]
    for (const [name, query] of checks) {
      const res = await client.query(query)
      console.log('CHECK', name, '=', JSON.stringify(res.rows[0]))
    }
    console.log('\nTodas las migraciones aplicaron correctamente.')
  } finally {
    await client.end().catch(() => {})
    await eg.stop().catch(() => {})
    try {
      rmSync(dataDir, { recursive: true, force: true })
    } catch {}
  }
}

run().catch((error) => {
  console.error('Error fatal:', error)
  process.exit(1)
})
