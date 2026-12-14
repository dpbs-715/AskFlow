import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import {
  adminFlowsPath,
  publicFlowsPath,
  publicFlowSchema,
  publicationSchema,
  participantSchema,
  endpointSchema,
} from '@askflow/contracts'
import { createApp } from './app.ts'
import { openDatabase } from './storage/database.ts'

const apiKey = crypto.randomUUID()
const endpoint = 'http://127.0.0.1:3000'
const definition = {
  schemaVersion: 1,
  title: 'Review',
  sections: [
    {
      id: 'group',
      title: 'Review',
      questions: [
        { id: 'q1', type: 'text', title: 'Owner?', allowNote: true },
        {
          id: 'q2',
          type: 'single',
          title: 'Choose',
          options: [
            { id: 'a', label: 'A' },
            { id: 'b', label: 'B' },
          ],
        },
      ],
    },
  ],
}
const body = { publish: true, definition }
const answer = {
  expectedQuestionRevision: 1,
  expectedRevision: 0,
  answer: { text: 'Supplier', note: 'Until dispatch' },
}
const bearer = `Bearer ${apiKey}`

function fixture(t: TestContext, file = ':memory:') {
  const db = openDatabase(file)
  t.after(() => {
    if (db.isOpen) db.close()
  })
  const app = createApp({ db, endpoint, apiKey })
  function write(
    path: string,
    input: unknown,
    key: string = crypto.randomUUID(),
    authorization?: string,
    cookie?: string,
  ) {
    const headers = new Headers({ 'Content-Type': 'application/json' })
    if (key) headers.set('Idempotency-Key', key)
    if (authorization) headers.set('Authorization', authorization)
    if (cookie) headers.set('Cookie', cookie)
    return app.request(path, {
      method: path.endsWith('/answer') ? 'PUT' : 'POST',
      headers,
      body: JSON.stringify(input),
    })
  }
  async function publish(key?: string) {
    const result = await write(adminFlowsPath, body, key, bearer)
    assert.equal(result.status, 201)
    const publication = publicationSchema.parse(await result.json())
    return { ...publication, path: publicFlowsPath + new URL(publication.shareUrl).pathname }
  }
  const read = async (path: string, cookie = '') =>
    publicFlowSchema.parse(await (await app.request(path, { headers: { cookie } })).json())
  function session(id: string, cookie: string) {
    return {
      id,
      cookie,
      read: (path: string) => read(path, cookie),
      write: (path: string, input: object, key?: string) =>
        write(path, { expectedParticipantId: id, ...input }, key, undefined, cookie),
    }
  }
  async function participate(path: string, nickname = 'Morgan') {
    const response = await write(`${path}/join`, { nickname }, '')
    assert.equal(response.status, 200)
    const participant = participantSchema.parse(await response.json())
    assert.equal(participant.nickname, nickname.trim())
    const header = response.headers.get('set-cookie')!
    assert.match(header, /HttpOnly/i)
    assert.match(header, /SameSite=Strict/i)
    assert.ok(header.includes(`Path=${path}`))
    return session(participant.id, header.split(';')[0]!)
  }
  return { db, app, write, publish, read, participate, session }
}

test('management authentication precedes parsing, and an empty key prevents startup', async (t) => {
  const { db, write, app } = fixture(t)
  assert.throws(() => createApp({ db, apiKey: '  ', endpoint }), /ASKFLOW_API_KEY/)
  for (const header of [undefined, 'Bearer invalid', apiKey]) {
    const response = await write(adminFlowsPath, null, '', header)
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { code: 'unauthorized' })
  }
  assert.equal((await write(adminFlowsPath, body, '', bearer)).status, 422)
  assert.equal(
    (
      await write(
        adminFlowsPath,
        { ...body, definition: { ...definition, language: 'unknown' } },
        'bad',
        bearer,
      )
    ).status,
    422,
  )
  assert.equal((await app.request('/api/v1/admin/other')).status, 401)
  assert.equal(db.prepare('SELECT count(*) AS n FROM flows').get()?.n, 0)
  assert.equal(endpointSchema.safeParse('not-a-url').success, false)
  assert.equal(endpointSchema.safeParse('http://ask.example.com').success, false)
  assert.equal(endpointSchema.safeParse('https://ask.example.com').success, true)
})

test('publication is idempotent and only a valid share ID reads the public projection', async (t) => {
  const { app, write, publish } = fixture(t)
  const first = await publish('release')
  assert.deepEqual(await publish('release'), first)
  const changed = await write(
    adminFlowsPath,
    { ...body, definition: { ...definition, title: 'Different' } },
    'release',
    bearer,
  )
  assert.equal(changed.status, 409)
  assert.deepEqual(await changed.json(), { code: 'key_conflict' })
  assert.equal((await app.request(`${publicFlowsPath}/${first.flowId}`)).status, 404)
  assert.equal((await app.request(publicFlowsPath)).status, 404)
  assert.equal((await app.request(`${first.path}/history`)).status, 404)
  const page = await app.request(first.path)
  assert.equal(page.headers.get('Cache-Control'), 'no-store')
  assert.equal(page.headers.get('Referrer-Policy'), 'no-referrer')
  const wire = await page.text()
  for (const secret of [apiKey, first.flowId, new URL(first.shareUrl).pathname.slice(1)])
    assert.ok(!wire.includes(secret))
  assert.equal(publicFlowSchema.parse(JSON.parse(wire)).definition.language, 'en')
})

test('invalid answers, blank nicknames, privileged fields and unknown questions leave no history', async (t) => {
  const { db, publish, write: request, participate } = fixture(t)
  const { path } = await publish()
  const url = `${path}/questions/q1/answer`
  assert.equal((await request(`${path}/join`, { nickname: ' ' })).status, 422)
  const { write } = await participate(path)
  for (const values of [
    { nickname: 'Someone else' },
    { participantId: crypto.randomUUID() },
    { expectedRevision: -1 },
    { status: 'confirmed' },
    { answer: { note: 'Only' } },
    { answer: { text: '   ' } },
    { answer: { text: 'A', confirmed: true } },
    { answer: { selectedOptionIds: ['a'] } },
  ]) {
    assert.equal((await write(url, { ...answer, ...values })).status, 422)
  }
  assert.equal((await write(`${path}/questions/q3/answer`, answer)).status, 404)
  assert.equal(
    (
      await write(`${path}/questions/q2/answer`, {
        ...answer,
        answer: { selectedOptionIds: ['a'], note: 'Not allowed' },
      })
    ).status,
    422,
  )
  assert.equal((await write(url, { ...answer, expectedQuestionRevision: 2 })).status, 409)
  assert.equal((await write(url, { ...answer, nickname: 'a'.repeat(70000) })).status, 413)
  assert.equal(db.prepare('SELECT count(*) AS n FROM answer_revisions').get()?.n, 0)
})

test('two participants can answer the same question with the same nickname and request key', async (t) => {
  const { publish, participate, read } = fixture(t)
  const { path } = await publish()
  const first = await participate(path, 'Alex')
  const second = await participate(path, 'Alex')
  assert.notEqual(first.id, second.id)
  const url = `${path}/questions/q1/answer`
  const responses = await Promise.all([
    first.write(url, answer, 'same-key'),
    second.write(url, { ...answer, answer: { text: 'Buyer' } }, 'same-key'),
  ])
  assert.deepEqual(
    responses.map((response) => response.status),
    [200, 200],
  )
  const one = await first.read(path)
  const two = await second.read(path)
  assert.equal(one.participant?.id, first.id)
  assert.deepEqual(one.answers[0]?.answer, answer.answer)
  assert.deepEqual(two.answers[0]?.answer, { text: 'Buyer' })
  assert.deepEqual(one.otherAnswers, [{ ...two.answers[0], legacy: false }])
  assert.deepEqual(two.otherAnswers, [{ ...one.answers[0], legacy: false }])
  const guest = await read(path)
  assert.equal(guest.participant, null)
  assert.equal(guest.answers[0]?.revision, 0)
  assert.equal(guest.otherAnswers.length, 2)
  const discussion = await first.write(`${path}/questions/q1/discuss`, {
    expectedRevision: 1,
    expectedQuestionRevision: 1,
  })
  assert.equal(discussion.status, 200)
  assert.equal((await second.read(path)).answers[0]?.status, 'answered')
  assert.equal((await second.read(path)).otherAnswers[0]?.status, 'discussing')
  assert.equal((await read(path)).otherAnswers.length, 2)
})

test('credentials are scoped to one flow and checked before any write or replay', async (t) => {
  const { db, publish, participate, write, read, app } = fixture(t)
  const { path } = await publish()
  const otherFlow = await publish()
  const author = await participate(path)
  const stranger = await participate(path)
  const url = `${path}/questions/q1/answer`
  const payload = { ...answer, expectedParticipantId: author.id }
  assert.equal((await author.write(url, answer, 'original')).status, 200)
  for (const cookie of [undefined, 'askflow_participant=invalid', stranger.cookie]) {
    for (const action of ['answer', 'discuss', 'resolve']) {
      const denied = await write(
        `${path}/questions/q1/${action}`,
        payload,
        'original',
        undefined,
        cookie,
      )
      assert.equal(denied.status, 403)
      assert.deepEqual(await denied.json(), { code: 'participant_required' })
    }
  }
  assert.equal((await author.write(`${otherFlow.path}/questions/q1/answer`, answer)).status, 403)
  assert.equal((await author.read(otherFlow.path)).participant, null)
  assert.equal((await write(url, { ...answer, nickname: 'Morgan' })).status, 422)
  const again = await write(
    `${path}/join`,
    { nickname: 'Different name' },
    '',
    undefined,
    author.cookie,
  )
  assert.deepEqual(await again.json(), { id: author.id, nickname: 'Morgan' })
  assert.equal(again.headers.get('set-cookie'), null)
  const wire = await (await app.request(path)).text()
  const raw = author.cookie.split('=')[1]!
  assert.ok(!wire.includes(author.id) && !wire.includes(raw))
  assert.ok(!JSON.stringify(await read(path, author.cookie)).includes(raw))
  const digest = db
    .prepare('SELECT credential_hash FROM participants WHERE id = ?')
    .get(author.id)?.credential_hash
  assert.notEqual(digest, raw)
  assert.equal(db.prepare('SELECT count(*) AS n FROM answer_revisions').get()?.n, 1)
})

test('the same browser cannot overwrite a newer revision from another tab', async (t) => {
  const { db, publish, participate } = fixture(t)
  const { path, flowId } = await publish()
  const { write, read } = await participate(path)
  const separate = await publish()
  const url = `${path}/questions/q1/answer`
  const inputs = [answer, { ...answer, answer: { text: 'Buyer' } }] as const
  const responses = await Promise.all(inputs.map((input, i) => write(url, input, `save-${i}`)))
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409])
  const winner = responses[0]?.status === 200 ? 0 : 1
  const loser = winner === 0 ? 1 : 0
  const current = await responses[winner]!.json()
  assert.deepEqual(await responses[loser]!.json(), {
    code: 'revision_conflict',
    latest: current,
  })
  assert.deepEqual(await (await write(url, inputs[winner], `save-${winner}`)).json(), current)
  assert.equal((await write(url, inputs[loser], `save-${winner}`)).status, 409)
  assert.equal(db.prepare('SELECT count(*) AS n FROM answer_revisions').get()?.n, 1)
  assert.equal((await read(separate.path)).answers[0]?.revision, 0)
  assert.deepEqual((await read(path)).answers[0], current)
  db.prepare('UPDATE flows SET share_id = NULL WHERE id = ?').run(flowId)
  assert.equal((await write(url, inputs[winner], `save-${winner}`)).status, 404)
})

test('clearing a discussion-only note does not create an invalid or answered record', async (t) => {
  const { publish, participate } = fixture(t)
  const { path } = await publish()
  const { write, read } = await participate(path)
  const url = `${path}/questions/q1/discuss`
  await write(url, { ...answer, answer: { note: 'Ask finance' } })
  await write(url, { ...answer, expectedRevision: 1, answer: { note: '' } })
  const current = (await read(path)).answers[0]!
  assert.equal(current.answer, null)
  assert.equal(current.status, 'discussing')
  assert.equal(current.revision, 2)
})

test('discussion is explicit, notes survive ordinary edits, and closed reviews reject new writes', async (t) => {
  const { db, publish, participate } = fixture(t)
  const { path, flowId } = await publish()
  const { write, read } = await participate(path, ' Kai ')
  const url = `${path}/questions/q1/`
  const stamp = { expectedQuestionRevision: 1 }
  const post = (action: string, expectedRevision: number, content?: unknown) =>
    write(url + action, { ...stamp, expectedRevision, answer: content })
  assert.equal((await post('discuss', 0, { note: 'Check with finance' })).status, 200)
  assert.equal((await post('resolve', 1)).status, 422)
  assert.equal((await post('answer', 1, { text: 'Buyer' })).status, 200)
  const pending = (await read(path)).answers[0]!
  assert.equal(pending.status, 'discussing')
  assert.deepEqual(pending.answer, { text: 'Buyer', note: 'Check with finance' })
  assert.equal(pending.updatedBy, 'Kai')
  assert.equal((await post('resolve', 2)).status, 200)
  assert.equal((await read(path)).answers[0]?.status, 'answered')
  assert.equal((await post('answer', 3, { text: 'Buyer', note: '' })).status, 200)
  assert.deepEqual((await read(path)).answers[0]?.answer, { text: 'Buyer' })
  db.prepare("UPDATE flows SET status = 'closed' WHERE id = ?").run(flowId)
  assert.equal((await post('answer', 4, { text: 'Carrier' })).status, 409)
  assert.equal((await read(path)).status, 'closed')
})

test('the review, history, and retry result survive closing and reopening a SQLite file', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'askflow-'))
  const file = join(folder, 'review.sqlite')
  try {
    const first = fixture(t, file)
    const { path } = await first.publish('publish')
    const url = `${path}/questions/q1/answer`
    const author = await first.participate(path)
    const saved = await (await author.write(url, answer, 'save')).json()
    first.db.close()
    const second = fixture(t, file)
    assert.equal((await second.publish('publish')).path, path)
    const restored = second.session(author.id, author.cookie)
    assert.deepEqual((await restored.read(path)).answers[0], saved)
    assert.deepEqual(await (await restored.write(url, answer, 'save')).json(), saved)
    assert.equal(second.db.prepare('PRAGMA integrity_check').get()?.integrity_check, 'ok')
    second.db.close()
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
