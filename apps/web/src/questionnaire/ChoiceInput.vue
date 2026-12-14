<script setup lang="ts">
import { computed, useId } from 'vue'
import { Lightbulb } from '@lucide/vue'
import { t } from '../i18n/index.ts'
import { inputLimits, type Answer, type ChoiceQuestion } from '@askflow/contracts'

const { question } = defineProps<{ question: ChoiceQuestion }>()
const answer = defineModel<Answer>({ required: true })
const name = useId()
const inputType = computed(() => (question.type === 'single' ? 'radio' : 'checkbox'))
const selected = computed(() =>
  'selectedOptionIds' in answer.value ? answer.value.selectedOptionIds : [],
)

function select(id: string) {
  const ids =
    question.type === 'single'
      ? [id]
      : selected.value.includes(id)
        ? selected.value.filter((optionId) => optionId !== id)
        : [...selected.value, id]
  answer.value = { selectedOptionIds: ids, note: answer.value.note }
}

function toggleCustom() {
  answer.value =
    'customAnswer' in answer.value
      ? { selectedOptionIds: [], note: answer.value.note }
      : { customAnswer: '', note: answer.value.note }
}

const customAnswer = computed({
  get: () => ('customAnswer' in answer.value ? answer.value.customAnswer : ''),
  set: (text: string) => {
    answer.value = { customAnswer: text, note: answer.value.note }
  },
})
</script>

<template>
  <div class="choices">
    <label v-for="option in question.options" :key="option.id" class="choice">
      <input
        :type="inputType"
        :name="name"
        :value="option.id"
        :checked="selected.includes(option.id)"
        @change="select(option.id)"
      />
      <span>
        {{ option.label }}
        <span v-if="question.recommendation?.optionIds.includes(option.id)" class="recommended">{{
          t.recommended
        }}</span>
        <small v-if="option.description">{{ option.description }}</small>
      </span>
    </label>
    <template v-if="question.allowCustomAnswer">
      <label class="choice">
        <input
          :type="inputType"
          :name="name"
          :checked="'customAnswer' in answer"
          @change="toggleCustom"
        />
        <span
          >{{ t.other }}<small v-if="question.type === 'multiple'">{{ t.replaces }}</small></span
        >
      </label>
      <textarea
        v-if="'customAnswer' in answer"
        v-model="customAnswer"
        :placeholder="t.alternativeHint"
        :aria-label="t.alternative"
        :maxlength="inputLimits.answer"
      />
    </template>
  </div>
  <p v-if="question.recommendation" class="reason">
    <Lightbulb :size="17" />
    <span
      ><strong>{{ t.reason }}</strong> {{ question.recommendation.reason }}</span
    >
  </p>
</template>

<style scoped>
.choices {
  display: grid;
  gap: 0.625rem;
}
.choice {
  display: flex;
  align-items: flex-start;
  gap: 0.8rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--control-line);
  border-radius: var(--radius-field);
  cursor: pointer;
  font-size: 0.95rem;
  font-weight: 550;
  line-height: 1.45;
}
.choice:hover {
  border-color: var(--field-line);
  background: var(--canvas);
}
.choice:has(input:checked) {
  border-color: var(--blue);
  background: var(--blue-wash);
}
.choice input {
  margin: 0.12rem 0 0;
  width: 1.125rem;
  height: 1.125rem;
  flex-shrink: 0;
  cursor: pointer;
}
.choice small {
  display: block;
  font-size: 0.875rem;
  font-weight: 400;
  color: var(--muted);
  margin-top: 0.2rem;
}
.recommended {
  display: inline-block;
  vertical-align: middle;
  margin-left: 0.35rem;
  color: var(--recommendation);
  background: var(--recommendation-wash);
  border-radius: var(--radius-badge);
  padding: 0.1rem 0.45rem;
  font-size: 0.74rem;
  font-weight: 600;
}
.reason {
  display: flex;
  align-items: start;
  gap: 0.5rem;
  color: var(--body);
  margin-top: 1rem;
  font-size: 0.875rem;
}
.reason svg,
.reason strong {
  color: var(--recommendation);
}
.reason svg {
  margin-top: 0.12rem;
}
.reason strong {
  font-weight: 600;
}
@media (max-width: 38rem) {
  .choice {
    padding: 0.8rem;
    gap: 0.65rem;
  }
  .recommended {
    margin: 0.2rem 0.25rem 0.1rem 0;
  }
}
</style>
