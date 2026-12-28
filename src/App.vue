<script setup lang="ts">
import HoverCard from './components/HoverCard.vue'
import { providePageState } from './composables/usePageState'
import { provideResourceCard } from './composables/useResourceCard'
import { watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import UiToastHost from './components/UiToastHost.vue'
import { useShortcuts } from './composables/useShortcuts'
useShortcuts()
providePageState()
const route = useRoute()
const { card, reset } = provideResourceCard(() => !!route.meta.admin)
watch(() => route.fullPath, reset)
</script>

<template>
	<RouterView />
	<UiToastHost />
	<HoverCard v-if="card" v-bind="card" />
</template>
