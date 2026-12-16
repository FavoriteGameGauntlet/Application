<script setup lang="ts">
import type { InterfaceLocation } from '../../interface/locations'
import UiPageTitle from './UiPageTitle.vue'

defineProps<{ location: InterfaceLocation; motif: string }>()
</script>

<template>
	<header class="page-header">
		<h1><UiPageTitle :location /></h1>
		<svg
			class="page-header__motif"
			width="216"
			height="70"
			viewBox="0 0 216 70"
			fill="none"
			aria-hidden="true"
		>
			<use :href="motif" />
		</svg>
	</header>
</template>

<style scoped>
h1 {
	margin: 0;
}
.page-header {
	display: flex;
	flex: none;
	height: 70px;
	align-items: center;
	justify-content: space-between;
	gap: var(--space-4);
}
.page-header__motif {
	display: block;
	width: clamp(128px, 24%, 216px);
	height: auto;
	max-width: 42%;
	flex-shrink: 1;
}
</style>
