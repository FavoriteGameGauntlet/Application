<script setup lang="ts">
import { ref } from 'vue'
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
	resizeHandle?: boolean
}

const { resizeHandle } = defineProps<Props>()

const model = defineModel<string>({ default: '' })
const overHandle = ref(false)

function updateCursor(event: PointerEvent) {
	if (!resizeHandle) return
	const field = event.currentTarget as HTMLTextAreaElement
	const bounds = field.getBoundingClientRect()
	const scale = bounds.width / field.offsetWidth
	const fromRight = (bounds.right - event.clientX) / scale - field.clientLeft
	const fromBottom = (bounds.bottom - event.clientY) / scale - field.clientTop
	overHandle.value =
		fromRight >= 0 && fromBottom >= 0 && fromRight < 16 && fromBottom < 16
}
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
			:class="{
				'ui-textarea--invalid': invalid,
				'ui-textarea--handle': resizeHandle,
				'ui-textarea--over-handle': overHandle,
			}"
			@pointermove="updateCursor"
			@pointerleave="overHandle = false"
			:aria-invalid="invalid || undefined"
			rows="3"
		></textarea>
		<template v-if="maxLength !== undefined" #counter>
			<UiCharacterCount :text="model" :limit="maxLength" />
		</template>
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

.ui-textarea--handle {
	box-sizing: content-box;
	width: auto;
	min-height: 2lh;
	max-height: 10lh;
	overflow-y: auto;
}

.ui-textarea--handle::-webkit-resizer {
	width: 16px;
	height: 16px;
	background: linear-gradient(
			135deg,
			transparent 40%,
			var(--text-muted) 40% 49%,
			transparent 49% 62%,
			var(--text-muted) 62% 71%,
			transparent 71%
		)
		center / 10px 10px no-repeat;
	cursor: ns-resize;
}

.ui-textarea--over-handle {
	cursor: ns-resize;
}

.ui-textarea:focus {
	border-color: var(--border-strong);
	box-shadow: var(--shadow-focus);
}

.ui-textarea--invalid {
	border-color: var(--danger);
}
</style>
