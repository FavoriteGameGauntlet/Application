<script setup lang="ts">
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'
import UiHoldButton from './ui/UiHoldButton.vue'
import type { InterfaceLocation } from '../interface/locations'

type Props = {
	location: InterfaceLocation
	open: boolean
	title?: string
	text: string
	okLabel?: string
	cancelLabel?: string
	busy?: boolean
	confirmDisabled?: boolean
	hold?: boolean
}

const { okLabel = 'Удалить', cancelLabel = 'Отмена' } = defineProps<Props>()

const emit = defineEmits<{ close: []; confirm: [] }>()
</script>

<template>
	<UiDialog :location :open :title :width="440" @close="!busy && emit('close')">
		<span class="confirm__text">{{ text }}</span>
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
