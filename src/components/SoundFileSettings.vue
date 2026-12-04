<script setup lang="ts">
import UiButton from './ui/UiButton.vue'
import UiIcon from './ui/UiIcon.vue'
import UiIconButton from './ui/UiIconButton.vue'

const {
	name,
	resetLabel,
	playing,
	error,
	busy,
	canPreview,
	embedded = false,
} = defineProps<{
	name?: string
	resetLabel: string
	playing: boolean
	error?: string
	busy?: boolean
	canPreview: boolean
	embedded?: boolean
}>()
const emit = defineEmits<{ reset: []; preview: []; choose: [] }>()
</script>

<template>
	<h3 v-if="!embedded" class="sound-file__title">Выбранный звук</h3>
	<div class="sound-file" :class="{ 'sound-file--embedded': embedded }">
		<div class="sound-file__track">
			<UiIcon name="volume-2" :size="20" />
			<div class="sound-file__text">
				<span v-if="name" class="sound-file__label">Пользовательский файл</span>
				<span class="sound-file__name" :title="name">
					{{ name ?? 'Стандартный звук' }}
				</span>
			</div>
			<UiIconButton
				v-if="name"
				class="sound-file__reset"
				type="button"
				icon="x"
				size="sm"
				:label="resetLabel"
				:disabled="busy"
				@click="emit('reset')"
			/>
		</div>

		<div class="sound-file__actions">
			<UiButton
				variant="outline"
				size="sm"
				:icon="playing ? 'square' : 'play'"
				:disabled="busy || !canPreview"
				@click="emit('preview')"
			>
				{{ playing ? 'Остановить' : 'Прослушать' }}
			</UiButton>
			<UiButton
				size="sm"
				icon="upload"
				:disabled="busy"
				@click="emit('choose')"
			>
				Выбрать файл
			</UiButton>
		</div>

		<span v-if="error" class="sound-file__error" role="alert">
			<UiIcon name="alert-triangle" :size="16" />
			{{ error }}
		</span>
	</div>
</template>

<style scoped>
.sound-file__title {
	margin: var(--space-5) 0 var(--space-2);
	font: 700 var(--fs-14) / var(--lh-snug) var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-strong);
}

.sound-file {
	display: flex;
	flex-direction: column;
	gap: 14px;
	padding: 14px 16px;
	background: var(--surface-page);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-md);
}

.sound-file--embedded {
	background: transparent;
	border-width: 1px 0 0;
	border-radius: 0;
}

.sound-file__track {
	display: flex;
	align-items: center;
	gap: 12px;
	min-width: 0;
	color: var(--text-muted);
}

.sound-file__text {
	display: flex;
	flex-direction: column;
	gap: 2px;
	min-width: 0;
}

.sound-file__label {
	font: var(--type-caption);
	color: var(--text-muted);
}

.sound-file__name {
	font: 600 var(--fs-14) / var(--lh-snug) var(--font-body);
	color: var(--text-strong);
	overflow-wrap: anywhere;
}

.sound-file__reset {
	flex: none;
}

.sound-file__actions {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}

.sound-file__error {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	font: var(--type-body-sm);
	color: var(--danger-text);
}
</style>
