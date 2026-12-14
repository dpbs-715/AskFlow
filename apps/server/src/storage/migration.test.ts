import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { openDatabase } from './database.ts'
import { readFlow, saveAnswer } from './flows.ts'
import { joinFlow } from './participants.ts'

test('v1 shared history remains visible but cannot be claimed using a previous display name', () => {
  const dir = mkdtempSync(join(tmpdir(), 'askflow-migration-'))
  const file = join(dir, 'old.sqlite')
  const share = 'x'.repeat(32)
  let db = new DatabaseSync(file)
  try {
    db.exec(readFileSync(new URL('./001-publication.sql', import.meta.url), 'utf8'))
    const definition = {
      schemaVersion: 1,
      title: 'Review',
      sections: [
        {
          id: 'group',
          title: 'Section',
          questions: [{ id: 'question', type: 'text', title: 'Owner?' }],
        },
      ],
    }
    db.prepare(`INSERT INTO flows VALUES ('old', ?, 'open', 1, ?, ?)`).run(
      share,
      JSON.stringify(definition),
      new Date().toISOString(),
    )
    for (const revision of [1, 2]) {
      db.prepare(
        `INSERT INTO answer_revisions VALUES ('old','question',1,?,'answer','answered',?,'Alex',?)`,
      ).run(revision, JSON.stringify({ text: `Legacy ${revision}` }), new Date().toISOString())
    }
    db.close()
    db = openDatabase(file)
    const { participant, credential } = joinFlow(db, share, 'Alex')
    const before = readFlow(db, share, credential)
    assert.equal(before.answers[0]?.revision, 0)
    assert.equal(before.otherAnswers.length, 1)
    assert.equal(before.otherAnswers[0]?.legacy, true)
    assert.deepEqual(before.otherAnswers[0]?.answer, { text: 'Legacy 2' })
    const saved = saveAnswer(db, {
      shareId: share,
      credential,
      questionId: 'question',
      operation: 'answer',
      key: 'new',
      input: {
        expectedParticipantId: participant.id,
        expectedQuestionRevision: 1,
        expectedRevision: 0,
        answer: { text: 'New answer' },
      },
    })
    assert.equal(saved.revision, 1)
    assert.deepEqual(readFlow(db, share, credential).otherAnswers, before.otherAnswers)
    assert.equal(db.prepare('SELECT count(*) AS n FROM answer_revisions').get()?.n, 3)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
    assert.equal(db.prepare('PRAGMA user_version').get()?.user_version, 3)
  } finally {
    if (db.isOpen) db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
