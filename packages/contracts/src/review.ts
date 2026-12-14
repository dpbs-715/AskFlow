import { z } from 'zod'
import { confirmationSchema, snapshotSchema } from './api.ts'
import { answerStatusSchema, flowStatusSchema } from './answer.ts'
import { flowDefinitionSchema, identifierSchema, questionSchema } from './definition.ts'

const revision = z.int().positive()
const flowInfo = z.strictObject({
  flowId: z.string(),
  title: z.string(),
  status: flowStatusSchema.exclude(['draft']),
  definitionRevision: revision,
})
export const flowListSchema = z.array(flowInfo.extend({ createdAt: z.iso.datetime() }))
export const definitionResultSchema = flowInfo.extend({ definition: flowDefinitionSchema })
export type DefinitionResult = z.infer<typeof definitionResultSchema>

export const appendFileSchema = z.strictObject({
  sectionId: identifierSchema,
  sectionTitle: z.string().trim().min(1).optional(),
  questions: z.array(questionSchema).min(1),
})
export const appendSchema = appendFileSchema.extend({ expectedDefinitionRevision: revision })
export type AppendInput = z.infer<typeof appendSchema>
export const appendResultSchema = flowInfo.extend({ added: z.array(z.string()) })
export const confirmSchema = z.strictObject({
  participantId: z.uuid(),
  expectedQuestionRevision: revision,
  expectedRevision: revision,
  expectedDecisionRevision: z.int().nonnegative().default(0),
})
export type ConfirmInput = z.infer<typeof confirmSchema>
export const reopenQuestionSchema = z.strictObject({ expectedDecisionRevision: revision })
export const decisionResultSchema = z.strictObject({
  questionId: z.string(),
  decisionRevision: revision,
  confirmed: z.boolean(),
})
export const closeSchema = z.strictObject({ allowPending: z.boolean().default(false) })
export const reopenFlowSchema = z.strictObject({})
export const stateResultSchema = flowInfo.extend({ pendingRequired: z.array(z.string()) })

export const resultQuerySchema = z.strictObject({
  format: z.enum(['json', 'markdown']).default('json'),
  scope: z.enum(['all', 'confirmed', 'pending']).default('all'),
})
export type ResultQuery = z.infer<typeof resultQuerySchema>
export const replySchema = snapshotSchema.extend({
  participantId: z.union([z.uuid(), z.literal('legacy')]),
  selectedLabels: z.array(z.string()),
})
export type Reply = z.infer<typeof replySchema>
const decision = confirmationSchema.extend({ source: replySchema })
export type Decision = z.infer<typeof decision>
const questionResult = z.strictObject({
  sectionId: z.string(),
  sectionTitle: z.string(),
  question: questionSchema,
  questionRevision: revision,
  decisionRevision: z.int().nonnegative(),
  status: answerStatusSchema,
  hasDifferences: z.boolean(),
  responses: z.array(replySchema),
  confirmation: decision.nullable(),
})
export type QuestionResult = z.infer<typeof questionResult>
export const resultsSchema = flowInfo.extend({
  description: z.string().optional(),
  progress: z.strictObject({
    total: z.int(),
    answered: z.int(),
    discussing: z.int(),
    confirmed: z.int(),
    pending: z.int(),
    differences: z.int(),
  }),
  questions: z.array(questionResult),
})
export type Results = z.infer<typeof resultsSchema>
export const historySchema = z.strictObject({
  flowId: z.string(),
  question: questionSchema,
  questionRevision: revision,
  answers: z.array(replySchema.extend({ operation: z.enum(['answer', 'discuss', 'resolve']) })),
  decisions: z.array(
    z.strictObject({
      decisionRevision: revision,
      operation: z.enum(['confirm', 'reopen']),
      createdAt: z.iso.datetime(),
      participantId: z.string().nullable(),
      answerRevision: revision.nullable(),
    }),
  ),
})
