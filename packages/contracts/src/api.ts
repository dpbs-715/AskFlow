import { z } from 'zod'
import {
  answerSchema,
  answerStatusSchema,
  flowStatusSchema,
  inputLimits,
  noteSchema,
  type Answer,
} from './answer.ts'
import { flowDefinitionSchema } from './definition.ts'

export const adminFlowsPath = '/api/v1/admin/flows'
export const publicFlowsPath = '/api/v1/public/flows'
export const shareIdSchema = z.string().regex(/^[A-Za-z0-9_-]{32}$/)
export const requestKeySchema = z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/)
export const nicknameSchema = z.string().trim().min(1).max(inputLimits.nickname)
export const joinSchema = z.strictObject({ nickname: nicknameSchema })
export const participantSchema = z.strictObject({ id: z.uuid(), nickname: nicknameSchema })
export type Participant = z.infer<typeof participantSchema>
export const endpointSchema = z
  .url()
  .refine((value) => {
    if (!URL.canParse(value)) return false
    const url = new URL(value)
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    return (
      (url.protocol === 'https:' || (local && url.protocol === 'http:')) &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password
    )
  })
  .transform((value) => new URL(value).origin)

export const publishSchema = z.strictObject({
  definition: flowDefinitionSchema,
  publish: z.literal(true),
})
export const publicationSchema = z.strictObject({
  flowId: z.string(),
  definitionRevision: z.int().positive(),
  shareUrl: z.url(),
})
export type Publication = z.infer<typeof publicationSchema>

// A discussion can start with just a note. This is not a valid answer for a normal save.
const contribution = z.union([answerSchema, z.strictObject({ note: noteSchema })])
export function hasResponse(
  input: z.infer<typeof contribution> | null | undefined,
): input is Answer {
  return !!input && ('text' in input || 'customAnswer' in input || 'selectedOptionIds' in input)
}
export const answerWriteSchema = z.strictObject({
  // Protect an old tab if the browser has since joined as a different participant.
  expectedParticipantId: participantSchema.shape.id,
  expectedQuestionRevision: z.int().positive(),
  expectedRevision: z.int().nonnegative(),
  answer: contribution.optional(),
})
export type AnswerWrite = z.infer<typeof answerWriteSchema>
export const operations = { answer: 'PUT', discuss: 'POST', resolve: 'POST' } as const
export type Operation = keyof typeof operations

export const snapshotSchema = z.strictObject({
  questionId: z.string(),
  questionRevision: z.int().positive(),
  revision: z.int().nonnegative(),
  status: answerStatusSchema,
  answer: contribution.nullable(),
  updatedBy: z.string().nullable(),
  updatedAt: z.iso.datetime().nullable(),
})
export type Snapshot = z.infer<typeof snapshotSchema>
const otherAnswerSchema = snapshotSchema.extend({ legacy: z.boolean() })
export type OtherAnswer = z.infer<typeof otherAnswerSchema>
export const confirmationSchema = z.strictObject({
  decisionRevision: z.int().positive(),
  confirmedAt: z.iso.datetime(),
  source: snapshotSchema,
})
export type Confirmation = z.infer<typeof confirmationSchema>
export const publicFlowSchema = z.strictObject({
  definition: flowDefinitionSchema,
  status: flowStatusSchema.exclude(['draft']),
  participant: participantSchema.nullable(),
  answers: z.array(snapshotSchema),
  otherAnswers: z.array(otherAnswerSchema),
  confirmations: z.array(confirmationSchema).default([]),
})
export type PublicFlow = z.infer<typeof publicFlowSchema>

export const apiErrorSchema = z.object({
  code: z.enum([
    'unauthorized',
    'participant_required',
    'not_found',
    'invalid_input',
    'too_large',
    'rate_limited',
    'revision_conflict',
    'definition_conflict',
    'decision_conflict',
    'not_answered',
    'not_confirmed',
    'required_pending',
    'already_open',
    'key_conflict',
    'confirmed',
    'closed',
    'internal',
  ]),
  latest: snapshotSchema.optional(),
  fields: z.array(z.string()).optional(),
})
export type ApiFailure = z.infer<typeof apiErrorSchema>
