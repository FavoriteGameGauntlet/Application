<script setup lang="ts">
import { RouterLink } from 'vue-router'
import logoOnDark from '../assets/fgg-horizontal-on-dark.svg'
import logoOnLight from '../assets/fgg-horizontal.svg'
import symbolOnDark from '../assets/fgg-symbol-on-dark.svg'
import symbolOnLight from '../assets/fgg-symbol.svg'
import { useThemeStore } from '../stores/themeStore'
import { interfacePages } from '../interface/application'
import { RouteName } from '../router/routeNames'

type Props = {
	height: number
	/** only the mark, for the places too narrow for the whole logo */
	symbol?: boolean
	homeLink?: boolean
}

const { height, symbol } = defineProps<Props>()

const themeStore = useThemeStore()
</script>

<template>
	<component
		:is="homeLink ? RouterLink : 'span'"
		class="logo"
		:class="{ 'logo--home': homeLink }"
		:to="homeLink ? { name: RouteName.Home } : undefined"
		:aria-label="homeLink ? interfacePages.home.label : undefined"
		:title="homeLink ? interfacePages.home.label : undefined"
	>
		<img
			:src="
				symbol
					? themeStore.isDark
						? symbolOnDark
						: symbolOnLight
					: themeStore.isDark
						? logoOnDark
						: logoOnLight
			"
			:alt="homeLink ? '' : 'Favorite Game Gauntlet'"
			:style="{ height: `${height}px` }"
		/>
	</component>
</template>

<style scoped>
.logo {
	display: inline-flex;
	flex: none;
	border-radius: var(--radius-xs);
}
.logo--home {
	position: relative;
	padding: 4px 8px;
	cursor: pointer;
	border-radius: var(--radius-sm);
	transition: background var(--dur-fast) var(--ease-out);
}
.logo--home:is(:hover, :focus-visible, [aria-current='page']) {
	background: var(--surface-sunken);
}
img {
	width: auto;
}
</style>
