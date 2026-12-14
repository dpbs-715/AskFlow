import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

export function transaction<T>(db: DatabaseSync, mode: 'read' | 'write', run: () => T): T {
  db.exec(mode === 'write' ? 'BEGIN IMMEDIATE' : 'BEGIN')
  try {
    const result = run()
    db.exec('COMMIT')
    return result
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  }
}

const migrations = ['./001-publication.sql', './002-individual-answers.sql', './003-decisions.sql']

export function openDatabase(path: string) {
  const db = new DatabaseSync(path)
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;')
    transaction(db, 'write', () => {
      const version = db.prepare('PRAGMA user_version').get()?.user_version
      if (typeof version !== 'number' || version < 0 || version > migrations.length) {
        throw new Error('Unsupported AskFlow database version.')
      }
      for (const migration of migrations.slice(version)) {
        db.exec(readFileSync(new URL(migration, import.meta.url), 'utf8'))
      }
    })
    return db
  } catch (error) {
    db.close()
    throw error
  }
}
