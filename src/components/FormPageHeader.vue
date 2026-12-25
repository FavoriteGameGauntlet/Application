<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import UiIconButton from './ui/UiIconButton.vue'
import UiIcon from './ui/UiIcon.vue'
import UiInput from './ui/UiInput.vue'
import { nameMaxLength } from '../constants/nameLimits'
const { named } = defineProps<{
	trail: string[]
	title: string
	named?: { name?: string }
	removable: boolean
}>()
const emit = defineEmits<{ back: [number]; remove: []; rename: [string] }>()
const name = ref<string>()
const heading = useTemplateRef<HTMLElement>('heading')
function start() {
	name.value = named?.name ?? ''
	void nextTick(() => heading.value?.querySelector('input')?.select())
}
function finish(save = true, focus = true) {
	if (name.value === undefined) return
	if (save) emit('rename', name.value.trim())
	name.value = undefined
	if (focus)
		void nextTick(() => heading.value?.querySelector('button')?.focus())
}
function onKeydown(event: KeyboardEvent) {
	if (event.isComposing || !['Escape', 'Enter'].includes(event.key)) return
	event.preventDefault()
	event.stopPropagation()
	finish(event.key === 'Enter')
}
function remove() {
	finish(true, false)
	emit('remove')
}
defineExpose({
	finish,
	get editing() {
		return name.value !== undefined
	},
})
</script>
<template>
	<div class="page-head">
		<div class="page-head__top">
			<nav aria-label="Путь в редакторе">
				<template v-for="(label, i) in trail" :key="i">
					<button type="button" :title="label" @click="emit('back', i)">
						{{ label }}
					</button>
					<UiIcon name="chevron-right" :size="14" />
				</template>
				<span aria-current="page" :title="title">{{ title }}</span>
			</nav>
			<UiIconButton
				v-if="removable"
				icon="trash-2"
				label="Удалить"
				type="button"
				@click="remove"
			/>
		</div>
		<div class="page-head__heading" ref="heading">
			<template v-if="name !== undefined">
				<UiInput
					v-model="name"
					compact
					:max-length="nameMaxLength"
					aria-label="Название"
					placeholder="Необязательно"
					@keydown="onKeydown"
				/>
				<UiIconButton
					type="button"
					size="sm"
					label="Применить название"
					icon="check"
					@click="finish()"
				/>
				<UiIconButton
					type="button"
					size="sm"
					label="Отменить переименование"
					icon="x"
					@click="finish(false)"
				/>
			</template>
			<template v-else>
				<h2 :title="title">{{ title }}</h2>
				<UiIconButton
					v-if="named"
					type="button"
					size="sm"
					label="Изменить название"
					icon="pencil"
					@click="start"
				/>
			</template>
		</div>
	</div>
</template>
<style scoped>
.page-head {
	width: 100%;
	min-width: 0;
	border-bottom: 1px solid var(--border-subtle);
	padding-bottom: var(--space-3);
}
.page-head__top,
.page-head__heading,
nav {
	display: flex;
	align-items: center;
	gap: var(--space-1);
	min-height: var(--form-control-height);
}
nav {
	flex: 1;
	min-width: 0;
	color: var(--text-muted);
	font: 600 14px/1.35 var(--font-body);
}
nav button {
	font: inherit;
	color: inherit;
	cursor: pointer;
	padding: var(--space-1) 0;
}
nav button:hover {
	color: var(--text-strong);
	text-decoration: underline;
	text-underline-offset: 3px;
}
nav button,
nav [aria-current],
h2 {
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	min-width: 0;
}
nav [aria-current] {
	color: var(--text-strong);
	font-weight: 700;
	flex-shrink: 0.5;
}
nav button,
nav [aria-current] {
	max-width: 22ch;
}
.page-head__heading {
	margin-top: var(--space-2);
}
.page-head :deep(.ui-icon-button) {
	flex: none;
}
h2 {
	font: 800 var(--fs-20)/1.2 var(--font-display);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	margin: 0;
	color: var(--text-strong);
}
.page-head__heading :deep(.ui-field) {
	position: relative;
	flex: 1;
}
.page-head__heading :deep(.ui-character-count) {
	position: absolute;
	right: var(--space-3);
	top: 50%;
	transform: translateY(-50%);
	pointer-events: none;
}
.page-head__heading :deep(.ui-input) {
	padding-right: 80px;
}
@container (width < 490px) {
	nav {
		gap: 2px;
		font-size: var(--fs-13);
	}
	h2 {
		font-size: var(--fs-18);
	}
}
</style>
