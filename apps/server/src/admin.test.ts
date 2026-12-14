import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import {
  adminFlowsPath,
  flowDefinitionSchema,
  historySchema,
  publicFlowSchema,
  resultsSchema,
  type Answer,
} from '@askflow/contracts'
import { createApp } from './app.ts'
import { openDatabase } from './storage/database.ts'
import { publishFlow, saveAnswer } from './storage/flows.ts'
import { joinFlow } from './storage/participants.ts'

const definition = flowDefinitionSchema.parse({
  schemaVersion: 1,
  title: 'Review',
  sections: [
    {
      id: 'first',
      title: 'First',
      questions: [
        {
          id: 'q1',
          type: 'multiple',
          title: 'Storage',
          required: true,
          allowNote: true,
          allowCustomAnswer: true,
          options: [
            { id: 'a', label: 'Tank' },
            { id: 'b', label: 'Warehouse' },
          ],
          recommendation: { optionIds: ['a'], reason: 'Available' },
        },
        { id: 'q2', type: 'text', title: 'Who owns the goods?', allowNote: true, required: true },
        { id: 'q3', type: 'text', title: 'Exception?' },
      ],
    },
  ],
})

function fixture(t: TestContext) {
  const db = openDatabase(':memory:')
  t.after(() => db.close())
  const apiKey = crypto.randomUUID()
  const endpoint = 'http://127.0.0.1:3000'
  const app = createApp({ db, apiKey, endpoint })
  const { flowId, shareUrl } = publishFlow(db, endpoint, definition, crypto.randomUUID())
  const shareId = new URL(shareUrl).pathname.slice(1)
  const base = `${adminFlowsPath}/${flowId}`
  const headers = { authorization: `Bearer ${apiKey}` }
  const get = (path: string) => app.request(base + path, { headers })
  const report = async (scope = 'all') =>
    resultsSchema.parse(await (await get(`/results?scope=${scope}`)).json())
  const read = async () =>
    publicFlowSchema.parse(await (await app.request(`/api/v1/public/flows/${shareId}`)).json())
  const write = (path: string, input: unknown, key: string = crypto.randomUUID()) =>
    app.request(base + path, {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
  function participant(nickname = 'Sam') {
    const user = joinFlow(db, shareId, nickname)
    const participantId = user.participant.id
    return {
      participantId,
      credential: user.credential!,
      save: (
        questionId: string,
        answer: Answer | undefined,
        expectedRevision = 0,
        operation: 'answer' | 'discuss' | 'resolve' = 'answer',
      ) =>
        saveAnswer(db, {
          shareId,
          questionId,
          credential: user.credential,
          key: crypto.randomUUID(),
          operation,
          input: {
            expectedParticipantId: participantId,
            expectedQuestionRevision: 1,
            expectedRevision,
            answer,
          },
        }),
      select: (revision = 1, decision = 0) => ({
        participantId,
        expectedQuestionRevision: 1,
        expectedRevision: revision,
        expectedDecisionRevision: decision,
      }),
    }
  }
  return { app, db, apiKey, base, flowId, shareId, get, report, read, write, participant }
}

const confirmPath = '/questions/q1/confirm'
const reopenPath = '/questions/q1/reopen'
const followUp = {
  expectedDefinitionRevision: 1,
  sectionId: 'first',
  questions: [{ id: 'q4', type: 'text', title: 'Next step?' }],
}

test('all management paths authenticate before disclosing or mutating reviews', async (t) => {
  const { app, base, get, write, apiKey, shareId } = fixture(t)
  for (const path of ['', '/results', '/questions/q1/history']) {
    assert.equal((await app.request(base + path)).status, 401)
    const response = await get(path)
    assert.equal(response.status, 200)
    const text = await response.text()
    assert.ok(!text.includes(apiKey) && !text.includes(shareId))
  }
  for (const path of [confirmPath, reopenPath, '/close', '/reopen', '/questions']) {
    const result = await app.request(base + path, {
      method: 'POST',
      headers: { authorization: 'Bearer invalid' },
    })
    assert.equal(result.status, 401)
    assert.equal((await write(path, { unknown: true })).status, 422)
  }
  assert.equal((await get('/results?format=html')).status, 422)
  assert.equal((await get('/results?scope=answered')).status, 422)
  assert.equal((await get('/questions/bogus/history')).status, 404)
  assert.equal(
    (
      await app.request(`${adminFlowsPath}/missing/results`, {
        headers: { authorization: `Bearer ${apiKey}` },
      })
    ).status,
    404,
  )
})

test('only one organizer can confirm the same decision revision and retries do not duplicate events', async (t) => {
  const { participant, write, get, report } = fixture(t)
  const first = participant('First')
  const second = participant('Second')
  first.save('q1', { selectedOptionIds: ['a'] })
  second.save('q1', { selectedOptionIds: ['b'] })
  const candidates = [first, second]
  const responses = await Promise.all(
    candidates.map((author, index) => write(confirmPath, author.select(), `confirm-${index}`)),
  )
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409])
  const winner = responses.findIndex((response) => response.status === 200)
  const chosen = candidates[winner]!
  assert.equal(
    (await report()).questions[0]?.confirmation?.source.participantId,
    chosen.participantId,
  )
  assert.equal((await write(confirmPath, chosen.select(), `confirm-${winner}`)).status, 200)
  assert.equal(
    historySchema.parse(await (await get('/questions/q1/history')).json()).decisions.length,
    1,
  )
})

test('reports keep same-name replies separate, compare complete answers and exclude credentials', async (t) => {
  const { report, participant, get, shareId, apiKey } = fixture(t)
  const a = participant(),
    b = participant()
  a.save('q1', { selectedOptionIds: ['a', 'b'], note: 'Only after inspection' })
  b.save('q1', { selectedOptionIds: ['b', 'a'], note: 'Only after inspection' })
  assert.equal((await report()).questions[0]?.hasDifferences, false)
  b.save('q1', { selectedOptionIds: ['b', 'a'], note: 'Only before inspection' }, 1)
  a.save('q2', { text: 'Carrier', note: 'Contract #5' })
  b.save('q2', { text: '<img src=x>\n# Unexpected heading' }, 0, 'discuss')
  const all = await report()
  assert.deepEqual(all.progress, {
    total: 3,
    answered: 2,
    discussing: 1,
    confirmed: 0,
    pending: 3,
    differences: 2,
  })
  assert.equal(all.questions[0]?.responses.length, 2)
  assert.equal(
    all.questions[0]?.responses.find((r) => r.participantId === b.participantId)?.revision,
    2,
  )
  assert.equal(all.questions[2]?.status, 'unanswered')
  assert.equal((await report('confirmed')).questions.length, 0)
  const markdown = await get('/results?format=markdown')
  assert.match(markdown.headers.get('content-type')!, /^text\/markdown/)
  const text = await markdown.text()
  for (const fragment of [
    'Tank',
    'Warehouse',
    'Only before inspection',
    'Only after inspection',
    'Recommendation only',
    'Available',
    'Carrier',
    '&lt;img',
  ])
    assert.ok(text.includes(fragment))
  assert.ok(!text.includes('<img') && !text.includes('\n# Unexpected'))
  for (const secret of [apiKey, shareId, a.credential, b.credential]) {
    assert.ok(!text.includes(secret) && !JSON.stringify(all).includes(secret))
  }
})

test('confirmation requires a current, resolved, complete answer, never a suggestion or a stale revision', async (t) => {
  const { write, report, participant } = fixture(t)
  const a = participant()
  const failed = async (body: object, code: string) => {
    const response = await write(confirmPath, body)
    assert.equal(response.status, 409)
    assert.deepEqual(await response.json(), { code })
  }
  await failed(a.select(), 'not_answered')
  a.save('q1', { customAnswer: 'Covered yard', note: 'Temporary only' }, 0, 'discuss')
  await failed(a.select(), 'not_answered')
  a.save('q1', undefined, 1, 'resolve')
  await failed(a.select(), 'revision_conflict')
  await failed({ ...a.select(2), expectedQuestionRevision: 2 }, 'revision_conflict')
  assert.equal((await report()).progress.confirmed, 0)
  assert.equal((await write(confirmPath, a.select(2))).status, 200)
  assert.deepEqual((await report()).questions[0]?.confirmation?.source.answer, {
    customAnswer: 'Covered yard',
    note: 'Temporary only',
  })
})

test('an explicit decision is separate from individual replies, locks all authors, and survives follow-ups and reopening the flow', async (t) => {
  const { participant, write, get, report, read, db } = fixture(t)
  const a = participant(),
    b = participant()
  a.save('q1', { selectedOptionIds: ['a'], note: 'Warehouse A only' })
  b.save('q1', { customAnswer: 'Alternative location' })
  const selected = a.select()
  const result = await write(confirmPath, selected, 'decide')
  assert.equal(result.status, 200)
  assert.deepEqual(await (await write(confirmPath, selected, 'decide')).json(), await result.json())
  assert.equal((await write(confirmPath, b.select(), 'decide')).status, 409)
  assert.equal((await write(confirmPath, b.select())).status, 409)
  for (const author of [a, b]) {
    assert.throws(() => author.save('q1', { selectedOptionIds: ['b'] }, 1), /confirmed/)
    assert.throws(() => author.save('q1', undefined, 1, 'discuss'), /confirmed/)
  }
  const all = await report()
  const first = all.questions[0]!
  assert.equal(first.responses.length, 2)
  assert.equal(first.confirmation?.source.participantId, a.participantId)
  assert.equal(first.confirmation?.source.answer?.note, 'Warehouse A only')
  assert.equal(first.status, 'confirmed')
  const locked = await read()
  assert.equal(locked.confirmations[0]?.source.answer?.note, 'Warehouse A only')
  assert.equal(locked.otherAnswers.length, 2)
  assert.ok(!JSON.stringify(locked).includes(a.participantId))
  const confirmed = await report('confirmed')
  assert.equal(confirmed.questions.length, 1)
  assert.deepEqual(confirmed.questions[0]?.responses, [])
  assert.ok(!JSON.stringify(confirmed).includes('Alternative location'))
  assert.deepEqual(
    (await report('pending')).questions.map((r) => r.question.id),
    ['q2', 'q3'],
  )
  const md = await (await get('/results?format=markdown&scope=confirmed')).text()
  assert.match(md, /Warehouse A only/)
  assert.ok(!md.includes('Alternative location'))
  assert.equal((await write('/questions', followUp, 'append')).status, 200)
  assert.equal((await write('/questions', followUp, 'append')).status, 200)
  const updated = await read()
  assert.equal(updated.answers.length, 4)
  assert.deepEqual(updated.confirmations, locked.confirmations)
  assert.deepEqual(updated.otherAnswers, locked.otherAnswers)
  assert.deepEqual(await (await write('/close', {})).json(), {
    code: 'required_pending',
    fields: ['q2'],
  })
  assert.equal((await read()).status, 'open')
  assert.equal((await write('/close', { allowPending: true })).status, 200)
  assert.equal((await read()).status, 'closed')
  assert.equal((await report()).progress.confirmed, 1)
  assert.equal(
    (await write('/questions', { ...followUp, expectedDefinitionRevision: 2 })).status,
    409,
  )
  assert.equal((await write(reopenPath, { expectedDecisionRevision: 1 })).status, 409)
  assert.equal((await write('/reopen', {})).status, 200)
  assert.equal((await read()).confirmations.length, 1)
  assert.equal((await write(reopenPath, { expectedDecisionRevision: 1 })).status, 200)
  assert.equal((await read()).confirmations.length, 0)
  assert.equal((await report()).progress.confirmed, 0)
  assert.equal((await write(confirmPath, selected)).status, 409)
  b.save('q1', { selectedOptionIds: ['b'] }, 1)
  assert.equal((await write(confirmPath, b.select(2, 2))).status, 200)
  const history = historySchema.parse(await (await get('/questions/q1/history')).json())
  assert.deepEqual(
    history.decisions.map((r) => r.operation),
    ['confirm', 'reopen', 'confirm'],
  )
  assert.equal(history.answers.length, 3)
  assert.equal(history.decisions[0]?.participantId, a.participantId)
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
})

test('follow-ups require a matching definition and never replace a question or silently rename a section', async (t) => {
  const { write, get, read, participant } = fixture(t)
  const a = participant()
  a.save('q2', { text: 'Owner' })
  assert.equal((await write('/questions', { ...followUp, sectionId: 'new' })).status, 422)
  assert.equal((await write('/questions', { ...followUp, sectionTitle: 'Renamed' })).status, 422)
  assert.equal(
    (
      await write('/questions', {
        ...followUp,
        questions: [...followUp.questions, { ...followUp.questions[0], id: 'q1' }],
      })
    ).status,
    422,
  )
  assert.equal((await get('')).status, 200)
  assert.equal((await read()).answers.length, 3)
  assert.equal(
    (await write('/questions', { ...followUp, sectionId: 'new', sectionTitle: 'New' })).status,
    200,
  )
  assert.equal((await write('/questions', followUp)).status, 409)
  assert.equal((await read()).definition.sections[1]?.title, 'New')
  assert.equal((await read()).otherAnswers[0]?.revision, 1)
  a.save('q2', { text: 'Updated' }, 1)
  assert.equal((await read()).otherAnswers[0]?.revision, 2)
})
