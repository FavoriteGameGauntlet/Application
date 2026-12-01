<script setup lang="ts">
import { computed, ref } from 'vue'
import FormDialog from '../../../components/FormDialog.vue'
import type { FormSection, FormValues } from '../../../components/formDialog'
import { useFeedbackStore } from '../../../stores/feedbackStore'
import { feedbackPages } from '../feedbackPages'

const emit = defineEmits<{ close: [] }>()
const store = useFeedbackStore()
const values = ref<FormValues>({ type: 'bug', text: '', page: '', form: '' })

const sections = computed<FormSection[]>(() => {
	const page = feedbackPages.find((p) => p.name === values.value.page)
	return [
		{
			title: 'Тип обращения',
			aside: {
				key: 'type',
				label: 'Тип обращения',
				type: 'segment',
				options: [
					{ value: 'bug', label: 'Ошибка' },
					{ value: 'wish', label: 'Пожелание' },
				],
			},
			fields: [],
		},
		{
			columns: '1fr 1fr',
			fields: [
				{
					key: 'page',
					label: 'Страница',
					type: 'select',
					placeholder: 'Не выбрана',
					when: { key: 'type', is: 'bug' },
					options: [
						{ value: '', label: 'Не выбрана' },
						...feedbackPages.map((p) => ({ value: p.name, label: p.name })),
					],
				},
				{
					key: 'form',
					label: 'Форма',
					type: 'select',
					placeholder: 'Не выбрана',
					when: { key: 'type', is: 'bug' },
					disabled: !page?.forms.length,
					options: [
						{ value: '', label: 'Не выбрана' },
						...(page?.forms ?? []).map((name) => ({
							value: name,
							label: name,
						})),
					],
				},
			],
		},
		{
			fields: [
				{
					key: 'text',
					label: 'Текст обращения',
					type: 'area',
					required: 'текст обращения',
					maxLength: 2000,
					placeholder:
						values.value.type === 'wish'
							? 'Что хотелось бы изменить?'
							: 'Что произошло?',
				},
			],
		},
	]
})

const send = async (input: FormValues) => {
	const text = String(input.text).trim()
	const page = feedbackPages.find((p) => p.name === input.page)
	const form = page?.forms.find((name) => name === input.form)
	const location = page ? { page: page.name, ...(form ? { form } : {}) } : {}
	const saved = await store.send(
		input.type === 'wish'
			? { type: 'wish', text }
			: { type: 'bug', text, ...location },
	)
	if (saved) emit('close')
}
</script>

<template>
	<FormDialog
		open
		title="Новое обращение"
		:width="560"
		:initial="{ type: 'bug', text: '', page: '', form: '' }"
		:sections
		:busy="store.busy"
		submit-label="Отправить"
		@change="values = $event"
		@save="send"
		@close="emit('close')"
	/>
</template>
