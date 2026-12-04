<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import { accountInterface } from '../interface/application'
import { locationTitle } from '../interface/locations'
import { applicationInfo } from '../services/applicationInfo'
import { SCALES, useScaleStore } from '../stores/scaleStore'
import { Theme, useThemeStore } from '../stores/themeStore'
import { TimerSoundStop, useTimerSoundStore } from '../stores/timerSoundStore'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'
import UiIcon from './ui/UiIcon.vue'
import UiIconButton from './ui/UiIconButton.vue'
import UiSegmented from './ui/UiSegmented.vue'
import UiSelect from './ui/UiSelect.vue'
import UiSwitch from './ui/UiSwitch.vue'
import UiTabs from './ui/UiTabs.vue'

const { open } = defineProps<{ open: boolean }>()

const emit = defineEmits<{ close: [] }>()

const scaleStore = useScaleStore()
const themeStore = useThemeStore()
const sound = useTimerSoundStore()

const location = accountInterface.children.settings
const tab = ref('appearance')
const dialogId = useId()
const panelId = (value: string) => `${dialogId}-${value}`
const icons: Record<string, string> = {
	appearance: 'sliders-horizontal',
	timerSound: 'volume-2',
	about: 'info',
}
const tabs = Object.entries(location.children).map(([value, section]) => ({
	value,
	label: locationTitle(section),
	icon: icons[value],
	panel: panelId(value),
}))

watch(
	() => open,
	(isOpen) => {
		if (isOpen) tab.value = 'appearance'
	},
)

const themeOptions = [
	{ value: Theme.Light, label: 'Светлая' },
	{ value: Theme.Dark, label: 'Тёмная' },
]

const stopOptions = [
	{ value: TimerSoundStop.Focus, label: 'При возврате в FGG' },
	{ value: TimerSoundStop.Button, label: 'Кнопкой в таймере' },
]

const scaleOptions = SCALES.map((s) => ({ value: String(s), label: `${s}%` }))

const onClose = () => {
	// a sound left playing has nobody to stop it once the window is gone
	sound.stop()
	emit('close')
}
</script>

<template>
	<UiDialog :location :open :width="912" layout="split" @close="onClose">
		<div class="settings">
			<div class="settings__layout">
				<div class="settings__sidebar">
					<UiTabs
						v-model="tab"
						:items="tabs"
						variant="vertical"
						aria-label="Разделы настроек"
					/>
				</div>
				<div class="settings__picker">
					<label :for="`${dialogId}-section`">Раздел</label>
					<UiSelect :id="`${dialogId}-section`" v-model="tab" :options="tabs" />
				</div>

				<section
					v-show="tab === 'appearance'"
					:id="panelId('appearance')"
					class="settings__panel"
					role="tabpanel"
					:aria-label="location.children.appearance.label"
					tabindex="0"
				>
					<h2 class="settings__title">
						{{ location.children.appearance.label }}
					</h2>
					<div class="settings__group">
						<div class="settings__row">
							Тема
							<UiSegmented
								label="Тема"
								:options="themeOptions"
								:model-value="themeStore.isDark ? Theme.Dark : Theme.Light"
								@update:model-value="themeStore.set($event as Theme)"
							/>
						</div>

						<div class="settings__row">
							Масштаб интерфейса
							<div class="settings__control">
								<UiSelect
									compact
									aria-label="Масштаб интерфейса"
									:options="scaleOptions"
									:model-value="String(scaleStore.scale)"
									@update:model-value="scaleStore.set(Number($event))"
								/>
							</div>
						</div>
					</div>
				</section>

				<section
					v-show="tab === 'timerSound'"
					:id="panelId('timerSound')"
					class="settings__panel"
					role="tabpanel"
					:aria-label="locationTitle(location.children.timerSound)"
					tabindex="0"
				>
					<h2 class="settings__title">
						{{ locationTitle(location.children.timerSound) }}
					</h2>
					<div class="settings__group">
						<div class="settings__row">
							Звук по окончании таймера
							<UiSwitch
								aria-label="Звук по окончании таймера"
								:model-value="sound.enabled"
								@update:model-value="sound.setEnabled($event)"
							/>
						</div>

						<div class="settings__row">
							Повторять звук
							<UiSwitch
								aria-label="Повторять звук"
								:disabled="!sound.enabled"
								:model-value="sound.repeat"
								@update:model-value="sound.setRepeat($event)"
							/>
						</div>

						<div class="settings__row">
							Остановка звука
							<div class="settings__control settings__control--wide">
								<UiSelect
									compact
									aria-label="Остановка звука"
									:disabled="!sound.enabled"
									:options="stopOptions"
									:model-value="sound.stopMode"
									@update:model-value="
										sound.setStopMode($event as TimerSoundStop)
									"
								/>
							</div>
						</div>
					</div>

					<h3 class="settings__subtitle">Выбранный звук</h3>
					<div class="settings__source">
						<div class="settings__track">
							<UiIcon name="volume-2" :size="20" />
							<div class="settings__track-text">
								<span v-if="sound.customName" class="settings__track-label">
									Пользовательский файл
								</span>
								<span class="settings__track-name" :title="sound.customName">
									{{ sound.customName ?? 'Стандартный звук' }}
								</span>
							</div>
							<UiIconButton
								v-if="sound.customName"
								class="settings__reset"
								type="button"
								icon="x"
								size="sm"
								label="Вернуть стандартный звук"
								@click="sound.reset()"
							/>
						</div>

						<div class="settings__actions">
							<UiButton
								variant="outline"
								size="sm"
								:icon="sound.isPlaying ? 'square' : 'play'"
								@click="sound.preview()"
							>
								{{ sound.isPlaying ? 'Остановить' : 'Прослушать' }}
							</UiButton>
							<UiButton size="sm" icon="upload" @click="sound.choose()">
								Выбрать файл
							</UiButton>
						</div>

						<span v-if="sound.chooseError" class="settings__error" role="alert">
							<UiIcon name="alert-triangle" :size="16" />
							{{ sound.chooseError }}
						</span>
					</div>
				</section>

				<section
					v-show="tab === 'about'"
					:id="panelId('about')"
					class="settings__panel"
					role="tabpanel"
					:aria-label="location.children.about.label"
					tabindex="0"
				>
					<h2 class="settings__title">{{ location.children.about.label }}</h2>
					<div class="settings__group">
						<div class="settings__row">
							<span>Версия приложения</span>
							<span class="settings__version">{{
								applicationInfo.version
							}}</span>
						</div>
					</div>
				</section>
			</div>
		</div>
	</UiDialog>
</template>

<style scoped>
.settings {
	display: grid;
	flex: 1;
	min-width: 0;
	container-type: inline-size;
}

.settings__layout {
	display: grid;
	min-height: 0;
	grid-template-columns: 232px minmax(0, 1fr);
	grid-template-rows: minmax(0, 1fr);
}

.settings__sidebar {
	padding: var(--space-3);
	overflow-y: auto;
	background: var(--surface-page);
	border-right: 1px solid var(--border-subtle);
}

.settings__picker {
	display: none;
}

.settings__panel {
	min-width: 0;
	overflow-y: auto;
	padding: var(--space-6) var(--space-8);
}

.settings__panel:focus-visible {
	outline: 2px solid var(--border-strong);
	outline-offset: -2px;
	box-shadow: none;
}

.settings__title {
	margin: 0 0 var(--space-4);
	font: 800 var(--fs-20) / var(--lh-snug) var(--font-display);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
}

.settings__subtitle {
	margin: var(--space-5) 0 var(--space-2);
	font: 700 var(--fs-14) / var(--lh-snug) var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-strong);
}

.settings__group {
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-md);
}

.settings__row {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: var(--space-2) var(--space-4);
	min-height: 54px;
	padding: var(--space-1) var(--space-4);
	font: var(--type-body-sm);
	color: var(--text-strong);
}

.settings__row + .settings__row {
	border-top: 1px solid var(--border-subtle);
}

.settings__control {
	width: 120px;
	max-width: 100%;
}

.settings__control--wide {
	width: 220px;
}

.settings__source {
	display: flex;
	flex-direction: column;
	gap: 14px;
	padding: 14px 16px;
	background: var(--surface-page);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-md);
}

.settings__track {
	display: flex;
	align-items: center;
	gap: 12px;
	min-width: 0;
	color: var(--text-muted);
}

.settings__track-text {
	display: flex;
	flex-direction: column;
	gap: 2px;
	min-width: 0;
}

.settings__track-label {
	font: var(--type-caption);
	color: var(--text-muted);
}

.settings__track-name {
	font: 600 var(--fs-14) / var(--lh-snug) var(--font-body);
	color: var(--text-strong);
	overflow-wrap: anywhere;
}

.settings__reset {
	flex: none;
}

.settings__actions {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}

.settings__error {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	font: var(--type-body-sm);
	color: var(--danger-text);
}

.settings__version {
	font: var(--type-mono);
}

@container (max-width: 600px) {
	.settings__layout {
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto minmax(0, 1fr);
	}

	.settings__sidebar {
		display: none;
	}

	.settings__picker {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-4);
		border-bottom: 1px solid var(--border-subtle);
		background: var(--surface-page);
		font: var(--type-body-sm);
	}

	.settings__panel {
		padding: var(--space-4);
	}
}
</style>
