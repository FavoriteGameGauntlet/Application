<script setup lang="ts">
import {
	catalogIcon,
	catalogKindLabel,
	type CatalogCardEntry,
	type CatalogCardView,
} from './catalogTable'
import UiIcon from './ui/UiIcon.vue'
defineProps<{
	view: CatalogCardView
	entry: CatalogCardEntry
	compact?: boolean
	kindLabel?: string
}>()
</script>
<template>
	<header class="identity" :class="{ compact }">
		<span class="symbol"><UiIcon :name="catalogIcon(view)" :size="21" /></span>
		<div class="intro">
			<div class="kind">{{ kindLabel ?? catalogKindLabel(view, entry) }}</div>
			<h3 v-if="compact">{{ entry.name }}</h3>
			<h2 v-else>{{ entry.name }}</h2>
		</div>
		<slot />
	</header>
</template>
<style scoped>
.identity {
	display: flex;
	align-items: center;
	gap: var(--space-3);
	flex-wrap: wrap;
}
.intro {
	flex: 1 1 190px;
	min-width: 0;
}
.symbol {
	display: grid;
	place-items: center;
	width: 38px;
	height: 44px;
	flex: none;
	clip-path: var(--hex-clip);
	background: var(--accent);
	color: var(--text-on-accent);
}
.kind {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	margin-bottom: var(--space-1);
}
h2 {
	font: 700 22px/1.2 var(--font-body);
	color: var(--text-strong);
	text-wrap: balance;
}

h2,
h3 {
	margin: 0;
}
.compact {
	flex-wrap: nowrap;
}
h3 {
	font: 700 var(--fs-20)/1.2 var(--font-display);
	color: var(--text-strong);
}
</style>
