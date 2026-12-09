<script setup lang="ts">
import { enforceTextLimit } from '../../utils/textInput'
import UiCharacterCount from './UiCharacterCount.vue'
import UiField from './UiField.vue'

defineOptions({ inheritAttrs: false })

type Props = {
	label?: string
	hint?: string
	error?: string
	invalid?: boolean
	maxLength?: number
	allowOverflow?: boolean
}

defineProps<Props>()

const model = defineModel<string>({ default: '' })
</script>

<template>
	<UiField :label :hint :error :invalid>
		<textarea
			v-model="model"
			v-bind="$attrs"
			@input.capture="
				!allowOverflow && enforceTextLimit($event, model, maxLength)
			"
			class="ui-textarea"
			:class="{ 'ui-textarea--invalid': invalid }"
			:aria-invalid="invalid || undefined"
			rows="3"
		></textarea>
		<UiCharacterCount
			v-if="maxLength !== undefined"
			:text="model"
			:limit="maxLength"
		/>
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
</style>
