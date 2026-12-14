# AskFlow v1 authoring

Use stable, nonempty section IDs and flow-wide question IDs. Use one concrete scenario per question. Explain the operational effect of each option. Present suggestions as recommendations with reasons; never prefill answers. Participants answer independently, can see others' replies, and can mark their own questions for discussion.

```json
{
  "schemaVersion": 1,
  "language": "en",
  "title": "Receiving a partial delivery",
  "description": "Answer for your location. Note any exceptions.",
  "sections": [
    {
      "id": "receiving",
      "title": "Receiving",
      "questions": [
        {
          "id": "partial-receipt",
          "type": "single",
          "title": "An order is for 100 units. Only 80 arrive. What gets recorded today?",
          "priority": "high",
          "required": true,
          "options": [
            { "id": "actual", "label": "Record 80 and leave 20 outstanding" },
            { "id": "wait", "label": "Wait for the remaining 20 before recording receipt" }
          ],
          "recommendation": {
            "optionIds": ["actual"],
            "reason": "Available stock reflects the delivery."
          },
          "allowCustomAnswer": true,
          "allowNote": true
        }
      ]
    }
  ]
}
```

- `single` and `multiple` require at least two options with unique IDs. `recommendation.optionIds` must reference valid options and have only one entry for `single`. `allowCustomAnswer` permits a replacement, not an additional selection.
- `text` omits `options`, `recommendation` and `allowCustomAnswer`. All types can enable `allowNote`. A note is a condition, not a standalone answer.
- `priority` defaults to `normal`; `required`, `allowCustomAnswer` and `allowNote` default to false where applicable. Use `description` for context and Markdown comparisons. Do not embed HTML, external resources, answers, or management fields.

For `append`, use a **different** JSON shape. The section must exist unless you also include `sectionTitle` for a new section. Supply the definition revision as a CLI option, not in this file. `validate` only checks complete definitions, not append files.

```json
{
  "sectionId": "receiving",
  "questions": [
    {
      "id": "shortage-owner",
      "type": "text",
      "title": "Who follows up on missing units?",
      "allowNote": true
    }
  ]
}
```
