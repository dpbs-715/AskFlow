import assert from 'node:assert/strict'
import { test } from 'node:test'
import { answerSchemaFor, questionSchema } from './index.ts'

const base = { id: 'owner', title: 'Who owns the inventory?' }
const choice = {
  ...base,
  options: [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
  ],
}
const single = answerSchemaFor(questionSchema.parse({ ...choice, type: 'single' }))
const multiple = answerSchemaFor(
  questionSchema.parse({
    ...choice,
    type: 'multiple',
    allowCustomAnswer: true,
    allowNote: true,
  }),
)
const text = answerSchemaFor(questionSchema.parse({ ...base, type: 'text', allowNote: true }))

test('selected IDs must be valid, distinct, and match the question type', () => {
  assert.equal(single.safeParse({ selectedOptionIds: ['a'] }).success, true)
  assert.equal(single.safeParse({ selectedOptionIds: ['a', 'b'] }).success, false)
  assert.equal(multiple.safeParse({ selectedOptionIds: ['a', 'b'] }).success, true)
  for (const ids of [[], ['b', 'b'], ['z']]) {
    assert.equal(multiple.safeParse({ selectedOptionIds: ids }).success, false)
  }
})

test('a custom answer replaces the selection, and notes are optional conditions, not answers', () => {
  const answer = { customAnswer: 'Joint ownership', note: 'Only after inspection.' }
  assert.deepEqual(multiple.parse(answer), answer)
  assert.equal(multiple.safeParse({ ...answer, selectedOptionIds: ['a'] }).success, false)
  assert.equal(multiple.safeParse({ note: answer.note }).success, false)
  assert.equal(multiple.safeParse({ customAnswer: ' ' }).success, false)
  assert.equal(single.safeParse({ customAnswer: answer.customAnswer }).success, false)
  assert.equal(single.safeParse({ selectedOptionIds: ['a'], note: 'Not allowed' }).success, false)
})

test('free text preserves conditions but cannot contain a selection or a client-supplied status', () => {
  const answer = { text: 'Warehouse', note: 'Until dispatch.' }
  assert.deepEqual(text.parse(answer), answer)
  assert.equal(text.safeParse({ text: '  ' }).success, false)
  assert.equal(text.safeParse({ ...answer, status: 'confirmed' }).success, false)
  assert.equal(text.safeParse({ selectedOptionIds: ['a'] }).success, false)
  assert.equal(multiple.safeParse({ text: 'Warehouse' }).success, false)
})
