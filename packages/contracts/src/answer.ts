import { z } from 'zod'
import type { Question } from './definition.ts'

export const flowStatusSchema = z.enum(['draft', 'open', 'closed'])
export const answerStatusSchema = z.enum(['unanswered', 'answered', 'discussing', 'confirmed'])
export type AnswerStatus = z.infer<typeof answerStatusSchema>

export const inputLimits = { nickname: 64, answer: 8000, note: 4000 } as const
const content = z
  .string()
  .max(inputLimits.answer)
  .refine((text) => text.trim().length > 0, 'An answer is required')
export const noteSchema = z.string().max(inputLimits.note)
const note = noteSchema.optional()
export const answerSchema = z.union([
  z.strictObject({ selectedOptionIds: z.array(content).min(1), note }),
  z.strictObject({ customAnswer: content, note }),
  z.strictObject({ text: content, note }),
])

export type Answer = z.infer<typeof answerSchema>

export function answerSchemaFor(question: Question) {
  return answerSchema.superRefine((answer, ctx) => {
    if (!question.allowNote && answer.note !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['note'], message: 'Notes are not allowed' })
    }
    if ('text' in answer || question.type === 'text') {
      if (!('text' in answer) || question.type !== 'text') {
        ctx.addIssue({ code: 'custom', message: 'Answer does not match the question type' })
      }
      return
    }
    if ('customAnswer' in answer) {
      if (!question.allowCustomAnswer) {
        ctx.addIssue({
          code: 'custom',
          path: ['customAnswer'],
          message: 'Custom answers are not allowed',
        })
      }
      return
    }
    const ids = answer.selectedOptionIds
    if (question.type === 'single' && ids.length !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['selectedOptionIds'],
        message: 'Select exactly one option',
      })
    }
    const available = new Set(question.options.map((option) => option.id))
    ids.forEach((id, index) => {
      if (!available.delete(id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['selectedOptionIds', index],
          message: 'Expected a unique option ID from this question',
        })
      }
    })
  })
}
