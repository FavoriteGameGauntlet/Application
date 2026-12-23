<script setup lang="ts">
import {
	useResourceCard,
	type CardSource,
} from '../composables/useResourceCard'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'
import UiHoldButton from './ui/UiHoldButton.vue'
import type { InterfaceLocation } from '../interface/locations'

const { trigger } = useResourceCard()
type Props = {
	titleResource?: CardSource
	location: InterfaceLocation
	open: boolean
	title?: string
	text?:
		| string
		| { before?: string; name: string; after: string; resource?: CardSource }
	okLabel?: string
	cancelLabel?: string
	busy?: boolean
	confirmDisabled?: boolean
	hold?: boolean
	focusDialog?: boolean
}

const { okLabel = 'Удалить', cancelLabel = 'Отмена' } = defineProps<Props>()

const emit = defineEmits<{ close: []; confirm: [] }>()
</script>

<template>
	<UiDialog
		:title-resource
		:location
		:open
		:title
		:width="440"
		:focus-dialog
		:close-label="cancelLabel"
		@close="!busy && emit('close')"
	>
		<span v-if="text" class="confirm__text">
			<template v-if="typeof text === 'string'">{{ text }}</template>
			<template v-else
				>{{ text.before }}«<span v-bind="trigger(text.resource)">{{
					text.name
				}}</span
				>»{{ text.after }}</template
			>
		</span>
		<slot name="details" />

		<template #footer>
			<UiButton variant="ghost" :disabled="busy" @click="emit('close')">{{
				cancelLabel
			}}</UiButton>
			<UiHoldButton
				v-if="hold && open"
				:label="okLabel"
				:disabled="busy || confirmDisabled"
				@confirm="emit('confirm')"
			/>
			<UiButton
				v-else
				variant="danger"
				:disabled="busy || confirmDisabled"
				@click="emit('confirm')"
			>
				{{ busy ? 'Выполняется…' : okLabel }}
			</UiButton>
		</template>
	</UiDialog>
</template>

<style scoped>
.confirm__text {
	text-wrap: pretty;
}
</style>
