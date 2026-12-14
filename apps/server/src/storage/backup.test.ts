import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { backup } from 'node:sqlite'
import { test } from 'node:test'
import { flowDefinitionSchema } from '@askflow/contracts'
import { openDatabase } from './database.ts'
import { publishFlow, readFlow, saveAnswer } from './flows.ts'
import { appendQuestions, decideQuestion } from './management.ts'
import { joinFlow } from './participants.ts'
import { questionHistory, results } from './results.ts'

test('an online SQLite backup restores the reviewed version, participant access, history and follow-ups', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'askflow-backup-'))
  const snapshot = join(folder, 'snapshot.sqlite')
  const db = openDatabase(join(folder, 'live.sqlite'))
  t.after(() => {
    db.close()
    rmSync(folder, { recursive: true, force: true })
  })
  const definition = flowDefinitionSchema.parse({
    schemaVersion: 1,
    title: 'Receipt',
    sections: [
      {
        id: 'receiving',
        title: 'Receiving',
        questions: [{ id: 'owner', title: 'Who owns the goods?', type: 'text', allowNote: true }],
      },
    ],
  })
  const { flowId, shareUrl } = publishFlow(db, 'http://127.0.0.1:3000', definition, 'publish')
  const shareId = new URL(shareUrl).pathname.slice(1)
  const { participant, credential } = joinFlow(db, shareId, 'Buyer')
  const questionId = 'owner'
  for (const [index, text] of ['Carrier', 'Supplier'].entries()) {
    saveAnswer(db, {
      shareId,
      credential,
      questionId,
      operation: 'answer',
      key: `save-${index}`,
      input: {
        expectedParticipantId: participant.id,
        expectedQuestionRevision: 1,
        expectedRevision: index,
        answer: { text, note: 'Until dispatch' },
      },
    })
  }
  decideQuestion(db, {
    flowId,
    questionId,
    key: 'confirm',
    input: {
      participantId: participant.id,
      expectedQuestionRevision: 1,
      expectedRevision: 2,
      expectedDecisionRevision: 0,
    },
  })
  appendQuestions(
    db,
    flowId,
    {
      expectedDefinitionRevision: 1,
      sectionId: 'receiving',
      questions: [
        {
          id: 'location',
          type: 'text',
          title: 'Where?',
          required: false,
          priority: 'normal',
          allowNote: false,
        },
      ],
    },
    'append',
  )
  const expected = results(db, flowId, 'all')
  const history = questionHistory(db, flowId, questionId)
  const publicView = readFlow(db, shareId, credential)
  await backup(db, snapshot)
  decideQuestion(db, { flowId, questionId, key: 'reopen', input: { expectedDecisionRevision: 1 } })
  assert.equal(results(db, flowId, 'all').progress.confirmed, 0)
  const restored = openDatabase(snapshot)
  try {
    assert.equal(restored.prepare('PRAGMA integrity_check').get()?.integrity_check, 'ok')
    assert.deepEqual(restored.prepare('PRAGMA foreign_key_check').all(), [])
    assert.deepEqual(results(restored, flowId, 'all'), expected)
    assert.deepEqual(questionHistory(restored, flowId, questionId), history)
    assert.deepEqual(readFlow(restored, shareId, credential), publicView)
  } finally {
    restored.close()
  }
})
