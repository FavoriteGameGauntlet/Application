<script setup lang="ts">
import TopbarControls from './TopbarControls.vue'
import UiBadge from './ui/UiBadge.vue'
import UiIconButton from './ui/UiIconButton.vue'
import { useMiniModeStore } from '../stores/miniModeStore'
import { useSessionStore } from '../stores/sessionStore'
import { partyInterface } from '../interface/application'
import { partyRoleLabel } from '../utils/partyRole'
import AppLogo from './AppLogo.vue'

defineProps<{ inParty?: boolean; admin?: boolean }>()
const miniModeStore = useMiniModeStore()
const sessionStore = useSessionStore()
</script>

<template>
	<header class="topbar">
		<div
			v-if="!inParty || admin"
			class="topbar__brand"
			:class="{ 'topbar__brand--admin': admin }"
		>
			<AppLogo
				:height="32"
				home-link
				:class="{ 'topbar__admin-logo': admin }"
			/>
		</div>

		<template v-if="inParty && sessionStore.season">
			<span class="season">{{ sessionStore.season.name }}</span>
			<UiBadge tone="navy">{{
				partyRoleLabel[sessionStore.season.role]
			}}</UiBadge>
		</template>

		<div class="topbar__spacer"></div>
		<slot />

		<UiIconButton
			v-if="inParty && sessionStore.season?.access.canRead !== false"
			icon="minimize-2"
			:label="partyInterface.children.miniTimer.label"
			@click="miniModeStore.toggle()"
		/>

		<TopbarControls :in-party />
	</header>
</template>

<style scoped>
.topbar {
	position: relative;
	z-index: 10;
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--space-3);
	height: var(--topbar-h);
	padding: 0 24px;
	background: var(--surface-card);
	border-bottom: 1px solid var(--border-subtle);
}

.topbar__brand {
	display: flex;
	flex: none;
}

.topbar__brand--admin {
	width: calc(var(--sidebar-w) - var(--space-3));
}

.topbar__admin-logo {
	margin-left: calc(-1 * var(--space-2));
}

.topbar__spacer {
	flex: 1;
}

.season {
	min-width: 0;
	overflow: hidden;
	font: var(--type-h4);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: var(--text-strong);
}
</style>
