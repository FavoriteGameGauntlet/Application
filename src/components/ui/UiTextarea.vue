<script setup lang="ts">
import UiField from './UiField.vue'

defineOptions({ inheritAttrs: false })

type Props = {
	label?: string
	hint?: string
	error?: string
	invalid?: boolean
	maxLength?: number
}

defineProps<Props>()

const model = defineModel<string>({ default: '' })
</script>

<template>
	<UiField :label :hint :error :invalid>
		<textarea
			v-model="model"
			v-bind="$attrs"
			class="ui-textarea"
			:class="{ 'ui-textarea--invalid': invalid }"
			:aria-invalid="invalid || undefined"
			rows="3"
		></textarea>
		<span v-if="maxLength !== undefined" class="ui-textarea__count">
			{{ [...model].length }} из {{ maxLength }}
		</span>
	</UiField>
</template>

<style scoped>
.ui-textarea {
	width: 100%;
	padding: 10px 14px;
	font: var(--type-body);
	color: var(--text-strong);
	resize: vertical;
	outline: 0;
	background: var(--surface-card);
	border: var(--border-width) solid var(--border-default);
	border-radius: var(--radius-sm);
}

.ui-textarea:focus {
	border-color: var(--border-strong);
	box-shadow: var(--shadow-focus);
}

.ui-textarea--invalid {
	border-color: var(--danger);
}

.ui-textarea__count {
	align-self: flex-end;
	font: var(--type-caption);
	color: var(--text-muted);
}
</style>
