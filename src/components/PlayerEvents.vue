<script setup lang="ts">
import type { Login } from '../api-facade/contracts'
import { usePageState, providePageTab } from '../composables/usePageState'
import { useJournalPages } from '../composables/useJournalPages'
import { RouteName } from '../router/routeNames'
import EventFeed from './EventFeed.vue'
import { playerInterface } from '../interface/application'

type Props = {
	login: Login
}

const { login } = defineProps<Props>()

providePageTab(() => login)
const depth = usePageState('events:' + login, 1)
const { entries, pending, ended, more } = useJournalPages(
	() => ({
		user: login,
		period: { hours: 24 },
	}),
	depth,
)
</script>

<template>
	<EventFeed
		:title="playerInterface.events.label"
		link-label="Вся история"
		:link-to="{
			name: RouteName.History,
			query: { user: login },
		}"
		:entries
		:loading="pending === 'more' || (pending === 'first' && !entries.length)"
		:ended
		empty-text="За сутки ничего не происходило."
		end-text="Больше событий за сутки нет"
		@more="more"
	/>
</template>
