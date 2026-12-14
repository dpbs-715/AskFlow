import type { OtherAnswer, Snapshot } from '@askflow/contracts'

export interface ChoiceVoter {
  name: string
  discussing: boolean
  isSelf: boolean
}

export interface ChoiceBucket {
  voters: ChoiceVoter[]
  count: number
  ratio: number
}

export interface ChoiceStats {
  total: number
  options: Record<string, ChoiceBucket>
  custom: ChoiceBucket
}

const emptyBucket: ChoiceBucket = { voters: [], count: 0, ratio: 0 }

export function computeChoiceStats(
  otherAnswers: readonly OtherAnswer[],
  ownAccepted?: Snapshot,
): ChoiceStats {
  const optionVoters = new Map<string, ChoiceVoter[]>()
  const customVoters: ChoiceVoter[] = []
  let total = 0

  const addSnapshot = (snapshot: Snapshot, isSelf: boolean) => {
    const answer = snapshot.answer
    if (!answer) return
    const voter: ChoiceVoter = {
      name: snapshot.updatedBy?.trim() || '—',
      discussing: snapshot.status === 'discussing',
      isSelf,
    }
    if ('selectedOptionIds' in answer && answer.selectedOptionIds.length > 0) {
      total++
      for (const id of answer.selectedOptionIds) {
        const list = optionVoters.get(id)
        if (list) list.push(voter)
        else optionVoters.set(id, [voter])
      }
    } else if ('customAnswer' in answer && answer.customAnswer.trim().length > 0) {
      total++
      customVoters.push(voter)
    }
  }

  for (const reply of otherAnswers) addSnapshot(reply, false)
  if (ownAccepted && ownAccepted.revision > 0) addSnapshot(ownAccepted, true)

  const options: Record<string, ChoiceBucket> = {}
  for (const [id, voters] of optionVoters) {
    options[id] = {
      voters,
      count: voters.length,
      ratio: total > 0 ? voters.length / total : 0,
    }
  }

  return {
    total,
    options,
    custom:
      customVoters.length > 0
        ? {
            voters: customVoters,
            count: customVoters.length,
            ratio: total > 0 ? customVoters.length / total : 0,
          }
        : emptyBucket,
  }
}

export function optionBucket(stats: ChoiceStats | undefined, optionId: string): ChoiceBucket {
  return stats?.options[optionId] ?? emptyBucket
}
