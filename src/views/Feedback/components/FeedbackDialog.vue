<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import FormDialog from '../../../components/FormDialog.vue'
import type { FormSection, FormValues } from '../../../components/formDialog'
import { useFeedbackStore } from '../../../stores/feedbackStore'
import { interfacePages } from '../../../interface/application'
import { locationOptions } from '../../../interface/locations'

const emit = defineEmits<{ close: [] }>()
const store = useFeedbackStore()
const values = ref<FormValues>({ type: 'bug', text: '', page: '', form: '' })

const routes = useRouter().getRoutes()
const pages = Object.keys(interfacePages).flatMap((value) => {
	const location = routes.find((route) => route.name === value)?.meta.location
	return location
		? [
				{
					value,
					label: location.label,
					forms: locationOptions(location).map((form) => ({
						...form,
						value: `${value}.${form.value}`,
					})),
				},
			]
		: []
})

const sections = computed<FormSection[]>(() => {
	const page = pages.find((p) => p.value === values.value.page)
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
						...pages.map(({ value, label }) => ({ value, label })),
					],
				},
				{
					key: 'form',
					label: 'Форма или блок',
					type: 'select',
					placeholder: 'Не выбрана',
					when: { key: 'type', is: 'bug' },
					disabled: !page?.forms.length,
					options: [{ value: '', label: 'Не выбрана' }, ...(page?.forms ?? [])],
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
					allowOverflow: true,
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
	const page = pages.find((p) => p.value === input.page)
	const form = page?.forms.find((option) => option.value === input.form)
	const location = page
		? { page: page.label, ...(form ? { form: form.label } : {}) }
		: {}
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
		:location="interfacePages.feedback.children.write"
		open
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
