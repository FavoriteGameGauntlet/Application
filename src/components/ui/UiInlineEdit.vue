<script setup lang="ts">
import UiIconButton from './UiIconButton.vue'
import UiInput from './UiInput.vue'
const { busy, invalid } = defineProps<{
	label: string
	placeholder?: string
	invalid?: boolean
	busy?: boolean
	maxLength?: number
	numeric?: boolean
	problem?: string
}>()
const value = defineModel<string>({ required: true })
const emit = defineEmits<{ save: []; cancel: [] }>()
</script>
<template>
	<form
		class="inline-edit"
		@submit.prevent="!busy && !invalid && emit('save')"
		@keydown.esc.stop.prevent="!busy && emit('cancel')"
	>
		<div class="inline-edit__field">
			<UiInput
				v-model="value"
				:aria-label="label"
				:placeholder
				:max-length
				:numeric
				:invalid
				:error="problem"
				:disabled="busy"
				compact
				auto-focus
			/>
		</div>
		<UiIconButton
			type="submit"
			icon="check"
			label="Сохранить"
			:disabled="busy || invalid"
		/>
		<UiIconButton
			type="button"
			icon="x"
			label="Отменить"
			:disabled="busy"
			@click="emit('cancel')"
		/>
	</form>
</template>
<style scoped>
.inline-edit {
	display: flex;
	align-items: flex-start;
	gap: 4px;
	min-width: 0;
}
.inline-edit__field {
	width: 260px;
	min-width: 0;
}
.inline-edit :deep(.ui-icon-button) {
	flex: none;
}
</style>
