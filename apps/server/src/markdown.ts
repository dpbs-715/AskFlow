import type { QuestionResult, Reply, Results } from '@askflow/contracts'

// All authored text is untrusted data, including names, option labels and free-form notes.
function literal(text: string) {
  return text
    .replace(/\p{Cc}/gu, (character) => (['\r', '\n', '\t'].includes(character) ? character : ''))
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/[\\`*_{}[\]()#!|~]/g, '\\$&')
    .replace(/^(\s*)([-+]|\d+\.)(?=\s)/, '$1\\$2')
    .replace(/\r\n?|\n/g, '<br>')
}

function renderReply(reply: Reply) {
  const { answer } = reply
  let content = 'No answer yet'
  if (answer && 'selectedOptionIds' in answer) {
    content = answer.selectedOptionIds
      .map((id, index) => `${literal(reply.selectedLabels[index] ?? id)} (${literal(id)})`)
      .join('; ')
  } else if (answer && 'customAnswer' in answer) content = `Other: ${literal(answer.customAnswer)}`
  else if (answer && 'text' in answer) content = literal(answer.text)
  const note = answer?.note ? `\n  - Note: ${literal(answer.note)}` : ''
  return `- **${literal(reply.updatedBy ?? '')}** (${reply.participantId}, revision ${reply.revision}, ${reply.status}, ${reply.updatedAt}): ${content}${note}`
}

function renderQuestion(item: QuestionResult) {
  const { question, confirmation } = item
  const lines = [
    `### ${literal(question.title)} (${literal(question.id)})`,
    '',
    `${item.status} · ${question.type} · ${question.priority} priority · ${question.required ? 'required' : 'optional'} · Question revision ${item.questionRevision} · Decision revision ${item.decisionRevision}`,
  ]
  if (question.description) lines.push('', literal(question.description))
  if (question.type !== 'text') {
    lines.push(
      '',
      ...question.options.map(
        (option) =>
          `- ${literal(option.label)} (${literal(option.id)})${option.description ? `: ${literal(option.description)}` : ''}`,
      ),
    )
    if (question.recommendation)
      lines.push(
        '',
        `**Recommendation only:** ${question.recommendation.optionIds.map(literal).join(', ')}. ${literal(question.recommendation.reason)}`,
      )
  }
  if (confirmation)
    lines.push(
      '',
      `**Confirmed by the organizer at ${confirmation.confirmedAt}**`,
      '',
      renderReply(confirmation.source),
    )
  if (item.responses.length) {
    lines.push(
      '',
      `**Individual responses${item.hasDifferences ? ' (different answers or conditions)' : ''}**`,
      '',
      ...item.responses.map(renderReply),
    )
  }
  return lines.join('\n')
}

export function markdownResults(report: Results) {
  const { progress } = report
  const lines = [
    `# ${literal(report.title)}`,
    '',
    `${literal(report.flowId)} · ${report.status} · Definition revision ${report.definitionRevision}`,
    '',
    `Overall: ${progress.total} questions, ${progress.answered} answered, ${progress.discussing} with discussion, ${progress.differences} with differences, ${progress.confirmed} confirmed, ${progress.pending} pending.`,
  ]
  if (report.description) lines.push('', literal(report.description))
  let section: string | undefined
  for (const item of report.questions) {
    if (section !== item.sectionId) {
      section = item.sectionId
      lines.push('', `## ${literal(item.sectionTitle)} (${literal(section)})`)
    }
    lines.push('', renderQuestion(item))
  }
  return lines.join('\n') + '\n'
}
