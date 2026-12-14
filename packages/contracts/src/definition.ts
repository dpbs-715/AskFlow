import { z } from 'zod'

export const languageSchema = z.enum(['en', 'zh-CN'])
export type Language = z.infer<typeof languageSchema>

const nonBlank = z.string().refine((text) => text.trim().length > 0, 'Must not be blank')
export const identifierSchema = nonBlank
  .refine((value) => value === value.trim(), 'Remove surrounding whitespace')
  .refine(
    (value) => value !== '.' && value !== '..' && !value.includes('\0') && value.isWellFormed(),
    'Invalid ID',
  )

const id = identifierSchema
const questionFields = {
  id,
  title: nonBlank,
  description: z.string().optional(),
  priority: z.enum(['normal', 'high']).default('normal'),
  required: z.boolean().default(false),
  allowNote: z.boolean().default(false),
}

const option = z.strictObject({ id, label: nonBlank, description: z.string().optional() })
const recommendation = z.strictObject({ optionIds: z.array(id).min(1), reason: nonBlank })

const choiceQuestion = z
  .strictObject({
    ...questionFields,
    type: z.enum(['single', 'multiple']),
    options: z.array(option).min(2),
    allowCustomAnswer: z.boolean().default(false),
    recommendation: recommendation.optional(),
  })
  .superRefine((question, ctx) => {
    const optionIds = new Set<string>()
    question.options.forEach((option, index) => {
      if (optionIds.has(option.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['options', index, 'id'],
          message: 'Duplicate option ID',
        })
      }
      optionIds.add(option.id)
    })

    const recommended = question.recommendation?.optionIds
    if (!recommended) return
    const path = ['recommendation', 'optionIds']
    if (question.type === 'single' && recommended.length > 1) {
      ctx.addIssue({
        code: 'custom',
        path,
        message: 'Recommend only one option for a single choice',
      })
    }
    const seen = new Set<string>()
    recommended.forEach((optionId, index) => {
      if (!optionIds.has(optionId) || seen.has(optionId)) {
        ctx.addIssue({
          code: 'custom',
          path: [...path, index],
          message: 'Expected a unique option ID from this question',
        })
      }
      seen.add(optionId)
    })
  })

const textQuestion = z.strictObject({ ...questionFields, type: z.literal('text') })
export const questionSchema = z.discriminatedUnion('type', [choiceQuestion, textQuestion])

const section = z.strictObject({ id, title: nonBlank, questions: z.array(questionSchema).min(1) })

export const flowDefinitionSchema = z
  .strictObject({
    schemaVersion: z.literal(1, { error: 'Expected schemaVersion 1' }),
    language: languageSchema.default('en'),
    title: nonBlank,
    description: z.string().optional(),
    sections: z.array(section).min(1),
  })
  .superRefine((flow, ctx) => {
    const sectionIds = new Set<string>()
    const questionIds = new Set<string>()
    flow.sections.forEach((section, index) => {
      if (sectionIds.has(section.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', index, 'id'],
          message: 'Duplicate section ID',
        })
      }
      sectionIds.add(section.id)
      section.questions.forEach((question, position) => {
        if (questionIds.has(question.id)) {
          ctx.addIssue({
            code: 'custom',
            path: ['sections', index, 'questions', position, 'id'],
            message: 'Question IDs must be unique across the entire flow',
          })
        }
        questionIds.add(question.id)
      })
    })
  })

export type FlowDefinition = z.infer<typeof flowDefinitionSchema>
export type Section = z.infer<typeof section>
export type Question = z.infer<typeof questionSchema>
export type ChoiceQuestion = z.infer<typeof choiceQuestion>

export class DefinitionError extends Error {
  readonly fields?: string[]
  constructor(message: string, fields?: string[]) {
    super(message)
    this.fields = fields
  }
}

export function parseDefinition(source: string): FlowDefinition {
  let input: unknown
  try {
    input = JSON.parse(source.replace(/^\uFEFF/, ''))
  } catch (error) {
    const location = error instanceof SyntaxError && error.message.match(/line \d+ column \d+/)
    throw new DefinitionError(location ? `Invalid JSON at ${location[0]}` : 'Invalid JSON')
  }
  const result = flowDefinitionSchema.safeParse(input)
  if (!result.success) {
    const paths = result.error.issues.map((issue) => issue.path.join('.') || 'JSON')
    throw new DefinitionError(z.prettifyError(result.error), paths)
  }
  return result.data
}
