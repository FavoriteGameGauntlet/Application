<script setup lang="ts">
import {
	computed,
	inject,
	onMounted,
	useTemplateRef,
	type InputTypeHTMLAttribute,
} from 'vue'
import UiCharacterCount from './UiCharacterCount.vue'
import { enforceTextLimit } from '../../utils/textInput'
import { inDialog } from './UiDialog.vue'
import UiField from './UiField.vue'
import UiIcon from './UiIcon.vue'
import UiIconButton from './UiIconButton.vue'

defineOptions({ inheritAttrs: false })

type Props = {
	type?: InputTypeHTMLAttribute
	label?: string
	maxLength?: number
	hint?: string
	error?: string
	/** the value is wrong: the border turns red, the text of the problem is elsewhere */
	invalid?: boolean
	icon?: string
	listSearch?: boolean
	clearSearch?: boolean
	disabled?: boolean
	autoFocus?: boolean
	/** 40px high, for dense forms */
	compact?: boolean
	/** a quiet label for a field inside a titled group */
	sub?: boolean
	/** tabular digits with the numeric keyboard */
	numeric?: boolean
}

const { type, autoFocus } = defineProps<Props>()

const emit = defineEmits<{ clear: [] }>()
const model = defineModel<string>({ default: '' })
/** a password field shows its text; bind it to share one state between fields */
const revealed = defineModel<boolean>('revealed', { default: false })

const dialog = inject(inDialog, false)

const isPassword = computed(() => type === 'password')
const inputType = computed(() =>
	isPassword.value && revealed.value ? 'text' : type,
)

const input = useTemplateRef('input')

function clear() {
	model.value = ''
	input.value?.focus({ preventScroll: true })
	emit('clear')
}
onMounted(() => {
	if (autoFocus) {
		input.value?.focus()
	}
})
</script>

<template>
	<UiField :label :hint :error :sub>
		<span
			class="ui-input"
			:class="{
				'ui-input--error': error || invalid,
				'ui-input--disabled': disabled,
				'ui-input--compact': compact,
				'ui-input--numeric': numeric,
				'ui-input--dialog': dialog,
				'ui-input--search': listSearch,
			}"
		>
			<UiIcon v-if="icon" :name="icon" :size="listSearch ? 15 : 18" />
			<input
				ref="input"
				v-model="model"
				v-bind="$attrs"
				:type="inputType"
				@input.capture="enforceTextLimit($event, model, maxLength)"
				:inputmode="numeric ? 'numeric' : undefined"
				:disabled
			/>
			<UiIconButton
				v-if="clearSearch && model"
				class="ui-input__clear"
				type="button"
				size="sm"
				icon="x"
				label="Очистить поиск"
				:disabled
				@mousedown.prevent
				@click="clear"
			/>
			<!-- mousedown.prevent keeps the caret in the field -->
			<button
				v-if="isPassword"
				type="button"
				class="ui-input__reveal"
				:aria-label="revealed ? 'Скрыть пароль' : 'Показать пароль'"
				:title="revealed ? 'Скрыть пароль' : 'Показать пароль'"
				:disabled
				@mousedown.prevent
				@click="revealed = !revealed"
			>
				<UiIcon :name="revealed ? 'eye-off' : 'eye'" :size="18" />
			</button>
		</span>
		<template v-if="maxLength !== undefined" #counter>
			<UiCharacterCount :text="model" :limit="maxLength" />
		</template>
	</UiField>
</template>

<style scoped>
.ui-input {
	display: flex;
	align-items: center;
	gap: 8px;
	height: 44px;
	padding: 0 14px;
	color: var(--text-muted);
	background: var(--surface-card);
	border: var(--border-width) solid var(--border-default);
	border-radius: var(--radius-sm);
	transition: box-shadow var(--dur-fast) var(--ease-out);
}

/* keyed on the input, so focus on the reveal button rings only the button */
.ui-input:has(input:focus) {
	border-color: var(--border-strong);
	box-shadow: var(--shadow-focus);
}

.ui-input--error,
.ui-input--error:has(input:focus) {
	border-color: var(--danger);
}

.ui-input--disabled {
	background: var(--surface-sunken);
}

.ui-input--search {
	height: 38px;
	padding: 0 10px;
	background: var(--surface-sunken);
	border: 0;
	--input-font: var(--type-body-sm);
}

.ui-input--dialog,
.ui-input--compact {
	height: var(--form-control-height);
}

.ui-input--compact {
	padding: 0 10px;
}

.ui-input--numeric,
.ui-input--dialog {
	--input-font: var(--form-control-font);
}

.ui-input--numeric input {
	font-variant-numeric: tabular-nums;
}

input {
	flex: 1;
	min-width: 0;
	font: var(--input-font, var(--type-body));
	color: var(--text-strong);
	outline: 0;
	box-shadow: none;
}

/* WebView2 draws its own eye, which vanishes after a blur */
input::-ms-reveal {
	display: none;
}

.ui-input__clear {
	flex: none;
	margin-right: -7px;
}
.ui-input__reveal {
	display: inline-flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 32px;
	height: 32px;
	margin-right: -7px;
	padding: 0;
	color: var(--text-muted);
	background: none;
	border: 0;
	border-radius: var(--radius-xs);
	cursor: pointer;
	transition: color var(--dur-fast) var(--ease-out);
}

.ui-input__reveal:hover:not(:disabled) {
	color: var(--text-strong);
}

.ui-input__reveal:disabled {
	cursor: not-allowed;
}
</style>
