<script setup lang="ts">
import type { InterfaceLocation } from '../interface/locations'
import UiIconButton from './ui/UiIconButton.vue'

defineProps<{ location: InterfaceLocation }>()
defineEmits<{ close: [] }>()
</script>

<template>
	<aside class="drawer" :aria-label="location.label">
		<div class="drawer__bar">
			<slot name="toolbar" />
			<div class="drawer__spacer"></div>
			<UiIconButton
				icon="x"
				size="sm"
				label="Закрыть"
				@click="$emit('close')"
			/>
		</div>
		<div class="drawer__body"><slot /></div>
		<slot name="footer" />
	</aside>
</template>

<style scoped>
/* above the page, under the dialogs (100) that its buttons open */
.drawer {
	position: fixed;
	top: var(--topbar-h);
	right: var(--resource-panel-width, 0px);
	bottom: 0;
	z-index: 5;
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	width: min(460px, 100vw);
	background: var(--surface-card);
	border-left: 1px solid var(--border-subtle);
	box-shadow: var(--shadow-3);
}

.drawer__bar {
	display: flex;
	flex: none;
	align-items: center;
	gap: 8px;
	padding: 12px 16px;
	border-bottom: 1px solid var(--border-subtle);
}

.drawer__spacer {
	flex: 1;
}

.drawer__body {
	flex: 1;
	min-height: 0;
	overflow: auto;
}
</style>
