<script setup lang="ts">
import type { CatalogLink } from './catalogDetails'
import { catalogIcon } from './catalogTable'
import { useResourceCard } from '../composables/useResourceCard'
import UiChange from './ui/UiChange.vue'
import UiIcon from './ui/UiIcon.vue'
type Relation = Omit<CatalogLink, 'view' | 'modifier'> & {
	view: CatalogLink['view'] | 'exchange'
}
defineProps<{ title: string; rows: Relation[] }>()
defineEmits<{ open: [index: number] }>()
const { trigger } = useResourceCard()
</script>
<template>
	<section class="related">
		<h3 class="title">{{ title }}</h3>
		<div class="relations">
			<div v-for="(link, i) in rows" :key="i" class="relation">
				<span
					class="source-icon"
					role="img"
					:title="link.iconLabel"
					:aria-label="link.iconLabel"
				>
					<UiIcon
						:name="
							link.view === 'exchange'
								? 'arrow-left-right'
								: catalogIcon(link.view)
						"
						:size="16"
					/>
				</span>
				<div v-if="!link.changes.length" class="source">
					<button
						type="button"
						class="link"
						v-bind="trigger(link.from)"
						@click="$emit('open', i)"
					>
						{{ link.name }}
					</button>
					<span v-if="link.context" class="meta">{{ link.context }}</span>
					<span v-if="link.note" class="meta">{{ link.note }}</span>
				</div>
				<template v-for="(change, j) in link.changes" :key="j">
					<UiChange class="related-amount" :change="change.amount" />
					<div v-if="j === 0 || change.who" class="source">
						<template v-if="j === 0">
							<strong v-bind="trigger(link.from)">{{ link.name }}</strong>
							<span v-if="link.context" class="meta">{{ link.context }}</span>
						</template>
						<span v-if="change.who" class="meta">{{ change.who }}</span>
						<span v-if="j === 0 && link.note" class="meta">{{
							link.note
						}}</span>
					</div>
				</template>
			</div>
		</div>
	</section>
</template>
<style scoped>
.related {
	padding: var(--section-pad, var(--space-4)) 0;
	border-top: 1px solid var(--border-subtle);
	display: grid;
	grid-template-columns: var(--section-width, clamp(184px, 26%, 218px)) minmax(
			0,
			1fr
		);
	gap: 8px var(--section-gap, var(--space-4));
	align-items: start;
}
.related:last-child {
	padding-bottom: 0;
}
.related .title {
	font: var(--form-control-font);
	color: var(--text-strong);
	font-weight: var(--fw-bold);
	line-height: var(--lh-normal);
	border: 0;
	margin: 0;
	padding: 0;
}
.source {
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
}
.source:nth-child(2) {
	grid-column: 2/-1;
}
.link,
strong {
	font-weight: var(--fw-semibold);
	color: var(--text-strong);
}
.link {
	text-align: left;
	text-decoration: underline;
	cursor: pointer;
	overflow-wrap: anywhere;
	padding: 0;
}
.meta,
.ui-icon {
	color: var(--text-muted);
}
.relations {
	display: grid;
	grid-template-columns: 16px max-content minmax(0, 1fr);
	column-gap: 10px;
}
.relation {
	display: grid;
	grid-template-columns: subgrid;
	grid-column: 1/-1;
	align-items: start;
	padding: 9px 0;
}
.relation:first-child {
	padding-top: 0;
}
.relation:last-child {
	padding-bottom: 0;
}
.relation + .relation {
	border-top: 1px solid var(--border-subtle);
}
.source-icon {
	display: flex;
	margin-top: 2px;
}
.related-amount {
	grid-column: 2;
	justify-self: end;
}
.source {
	gap: 2px 10px;
}
.meta {
	font: var(--type-caption);
}

@container (max-width:540px) {
	.related {
		grid-template-columns: minmax(0, 1fr);
		padding-block: var(--space-3);
	}
	.related .title {
		font-size: var(--fs-16);
	}
}
</style>
