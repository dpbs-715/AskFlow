import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flowDefinitionSchema, parseDefinition, questionSchema } from './index.ts'

const options = [
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Beta' },
]
const choice = { id: 'pick', title: 'Choose', type: 'single', options }
const section = { id: 'first', title: 'First', questions: [choice] }
const flow = { schemaVersion: 1, title: 'Review', sections: [section] }

test('loads a UTF-8 definition, applies defaults, and preserves authored content', () => {
  const parsed = parseDefinition('\uFEFF' + JSON.stringify(flow))
  assert.deepEqual(parsed.sections[0]?.questions[0], {
    ...choice,
    required: false,
    priority: 'normal',
    allowNote: false,
    allowCustomAnswer: false,
  })
  assert.equal('required' in choice, false)
})

test('reports invalid JSON and nested field paths without echoing source text', () => {
  assert.throws(() => parseDefinition('invalid private source'), /^Error: Invalid JSON$/)
  const broken = { ...flow, sections: [{ ...section, questions: [{ ...choice, title: '  ' }] }] }
  assert.throws(
    () => parseDefinition(JSON.stringify(broken)),
    /sections\[0\]\.questions\[0\]\.title/,
  )
})

test('rejects unknown versions, empty flows, and management or answer data', () => {
  for (const patch of [
    { schemaVersion: 2 },
    { title: '' },
    { sections: [] },
    { sections: [{ ...section, questions: [] }] },
    { shareId: 'private' },
    { apiKey: 'secret' },
    { answers: [] },
  ]) {
    assert.equal(flowDefinitionSchema.safeParse({ ...flow, ...patch }).success, false)
  }
  assert.equal(
    questionSchema.safeParse({ ...choice, answer: { selectedOptionIds: ['a'] } }).success,
    false,
  )
})

test('enforces unique section IDs, flow-wide question IDs, and question-local option IDs', () => {
  const otherQuestion = { ...choice, id: 'second-choice' }
  const otherSection = { ...section, id: 'second' }
  const withSecond = (second: typeof section) =>
    flowDefinitionSchema.safeParse({ ...flow, sections: [section, second] })
  assert.equal(withSecond({ ...otherSection, questions: [otherQuestion] }).success, true)
  assert.equal(withSecond({ ...section, questions: [otherQuestion] }).success, false)
  assert.equal(withSecond(otherSection).success, false)
  assert.equal(
    questionSchema.safeParse({ ...choice, options: [...options, ...options] }).success,
    false,
  )
})

test('checks type-specific fields and requires at least two valid options', () => {
  for (const patch of [
    { type: 'text' },
    { type: 'slider' },
    { id: ' ' },
    { options: options.slice(1) },
    { options: [...options, { id: 'c', label: ' ' }] },
    { priority: 'urgent' },
  ]) {
    assert.equal(questionSchema.safeParse({ ...choice, ...patch }).success, false)
  }
  assert.equal(
    questionSchema.safeParse({ type: 'text', id: 'owner', title: 'Owner?', allowNote: true })
      .success,
    true,
  )
})

test('recommendations cannot select nonexistent, repeated, or excess options', () => {
  const recommend = (type: string, optionIds: string[]) =>
    questionSchema.safeParse({
      ...choice,
      type,
      recommendation: { optionIds, reason: 'Easier to track' },
    }).success
  assert.equal(recommend('single', ['a']), true)
  assert.equal(recommend('multiple', ['a', 'b']), true)
  assert.equal(recommend('single', ['a', 'b']), false)
  assert.equal(recommend('multiple', ['a', 'a']), false)
  assert.equal(recommend('multiple', ['c']), false)
  assert.equal(recommend('single', []), false)
})
