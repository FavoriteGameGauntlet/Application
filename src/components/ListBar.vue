<script setup lang="ts">
import UiInput from './ui/UiInput.vue'

const query = defineModel<string>('query', { default: '' })
</script>

<template>
	<div class="list-bar">
		<slot name="before-search" />
		<div class="list-bar__search">
			<UiInput v-model="query" compact icon="search" label="Поиск" />
		</div>
		<div v-if="$slots.default" class="list-bar__filters"><slot /></div>
	</div>
</template>

<style scoped>
.list-bar {
	display: flex;
	flex-wrap: wrap;
	align-items: flex-end;
	gap: 24px;
}

.list-bar__search {
	width: min(var(--list-search-width), 100%);
}

.list-bar__filters {
	display: flex;
	align-items: center;
	min-height: var(--form-control-height);
}

.list-bar__filters:empty {
	display: none;
}
</style>
