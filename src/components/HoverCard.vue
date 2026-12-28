<script setup lang="ts">
import ActionChoices from './ActionChoices.vue'
import UiIcon from './ui/UiIcon.vue'
import UiChange from './ui/UiChange.vue'
import EffectConditions from './EffectConditions.vue'
import { useTriggerNames } from '../composables/useTriggerNames'
import type { CardContent } from '../composables/useResourceCard'
import { profileStats, userStatusView } from '../utils/userStatus'
import MemberIdentity from './MemberIdentity.vue'
import UiBadge from './ui/UiBadge.vue'
import { computed, useTemplateRef, watchPostEffect } from 'vue'
import { formatPointValue } from '../utils/format'
import { useResourcesStore } from '../stores/resourcesStore'
import { catalogSections, price, wheelFacts } from './catalogDetails'
import CatalogIdentity from './CatalogIdentity.vue'
import UiPopover from './ui/UiPopover.vue'
import UiScrollArea from './ui/UiScrollArea.vue'

const { anchor, owner, focus, content } = defineProps<{
	id: string
	anchor: HTMLElement
	owner: HTMLElement
	pointerX?: number
	focus: boolean
	content: CardContent
}>()
const emit = defineEmits<{ keep: []; leave: []; close: [] }>()
// The active cell can stretch across a column, even when its label is just one word.
function labelRect() {
	// A history row can contain a separate player preview before its resource.
	const label =
		Array.from(owner.querySelectorAll('[data-card-label]')).find(
			(el) => el.closest('[data-card-source]') === owner,
		) ?? owner
	// Keep the signed amount visible when the card opens to the left of a badge.
	const anchorBox = label.closest('[data-card-anchor]')
	if (anchorBox) return anchorBox.getBoundingClientRect()
	const bounds = label.getBoundingClientRect()
	if (bounds.width <= 1 || bounds.height <= 1)
		return owner.getBoundingClientRect()

	const range = document.createRange()
	range.selectNodeContents(label)
	const text = range.getBoundingClientRect()
	// Ellipsis and line clamping can hide part of the range.
	const left = Math.max(bounds.left, text.left)
	const right = Math.min(bounds.right, text.right)
	const top = Math.max(bounds.top, text.top)
	const bottom = Math.min(bounds.bottom, text.bottom)
	if (right <= left || bottom <= top) return bounds
	return new DOMRect(left, top, right - left, bottom - top)
}

const scroll = useTemplateRef('scroll')
watchPostEffect(() => {
	if (focus) scroll.value?.el?.focus({ preventScroll: true })
})
function onKeydown(event: KeyboardEvent) {
	// Enter must not submit a dialog behind the focused preview.
	if (event.key === 'Enter') event.stopPropagation()
	if (event.key !== 'Tab') return
	event.stopPropagation()
	event.preventDefault()
	anchor.focus({ preventScroll: true })
	emit('close')
}
const resources = useResourcesStore()
const nameOf = useTriggerNames()
const sections = computed(() => {
	if ('member' in content) return []
	const { view, entry, wishlist } = content
	const result = catalogSections(view, entry, nameOf)
	const costSource = wishlist ?? entry.group
	if (
		costSource &&
		(entry.group?.kind === 'changes' || wishlist || costSource.cost.length)
	) {
		const costs = price(costSource, resources.pointTypes)
		result.push({
			title: 'Цена прокрута',
			lines: costs.length ? costs : [{ text: 'Бесплатно' }],
		})
	}
	return result
})
const facts = computed(() => {
	if ('member' in content) return profileStats(content.member)
	const { entry, wishlist, groupOnly } = content
	if (wishlist) return [{ label: 'Игр', value: String(wishlist.count) }]
	const group = entry.group
	if (!group) return []
	if (!groupOnly) return wheelFacts(group)
	const count = {
		label: group.kind === 'games' ? 'Игр' : 'Пунктов',
		value: String(group.entries.length),
	}
	return group.system ? [] : [count, ...wheelFacts(group).slice(1)]
})
const limits = computed(() => {
	if ('member' in content) return []
	const { entry } = content
	return [
		{ label: 'Минимум', value: entry.minimum },
		{ label: 'Старт', value: entry.startValue },
		{ label: 'Максимум', value: entry.maximum },
	].flatMap(({ label, value }) =>
		value == null ? [] : [{ label, value: formatPointValue(value) }],
	)
})
</script>
<template>
	<UiPopover
		:open="true"
		:anchor
		:beside="labelRect"
		:pointer-x
		:min-width="'member' in content ? 310 : 380"
		:surface="'member' in content ? 'profile' : 'card'"
		@close="emit('close')"
	>
		<UiScrollArea
			:id
			ref="scroll"
			tabindex="-1"
			role="region"
			:aria-label="
				'member' in content
					? (content.member.displayName ?? content.member.user.login)
					: content.entry.name
			"
			@mouseenter="emit('keep')"
			@mouseleave="emit('leave')"
			@focus="emit('keep')"
			@blur="emit('leave')"
			@keydown="onKeydown"
		>
			<article class="detail" :class="{ profile: 'member' in content }">
				<template v-if="'member' in content">
					<MemberIdentity :member="content.member" preview>
						<UiBadge :tone="userStatusView[content.member.status].tone" dot>{{
							userStatusView[content.member.status].label
						}}</UiBadge>
					</MemberIdentity>
					<p>
						Текущая игра
						<strong>{{ content.member.currentGame ?? 'нет игры' }}</strong>
					</p>
				</template>
				<template v-else>
					<CatalogIdentity
						class="identity"
						:view="content.view"
						:entry="content.entry"
						compact
						:kind-label="
							content.groupOnly || content.wishlist
								? 'Группа колеса'
								: undefined
						"
					/>
					<p v-if="content.entry.description">
						{{ content.entry.description }}
					</p>
				</template>
				<div v-if="facts.length" class="limits">
					<div v-for="fact in facts" :key="fact.label">
						<span>{{ fact.label }}</span>
						<strong>{{ fact.value }}</strong>
					</div>
				</div>
				<div
					v-if="'entry' in content && content.entry.usesMax != null"
					class="meter"
				>
					<span>Максимум применений</span
					><strong>{{ content.entry.usesMax }}</strong>
				</div>
				<div v-if="limits.length" class="limits">
					<div v-for="limit in limits" :key="limit.label">
						<span>{{ limit.label }}</span>
						<b>{{ limit.value }}</b>
					</div>
				</div>
				<template v-for="section of sections" :key="section.title">
					<section
						v-if="
							section.lines.length ||
							section.note ||
							section.selection ||
							section.plan
						"
					>
						<EffectConditions
							v-if="section.plan"
							:plan="section.plan"
							:user="'user' in content ? content.user : undefined"
							:progress="'progress' in content ? content.progress : undefined"
							passive
						/>
						<h4 v-else>{{ section.title }}</h4>
						<ActionChoices v-if="section.selection" :list="section.selection" />
						<p v-if="section.note" class="note">{{ section.note }}</p>
						<div
							v-for="(line, j) in section.lines"
							:key="j"
							class="line"
							:class="{
								'line--labelled': line.label,
							}"
						>
							<span v-if="line.label" :class="{ 'with-icon': line.icon }">
								<UiIcon
									v-if="line.icon"
									:name="line.icon"
									:size="16"
									first-line
								/>{{ line.label }}
							</span>
							<UiChange
								v-if="line.amount != null"
								class="amount"
								preview="passive"
								:change="line"
							/><strong v-else>{{ line.text }}</strong>
						</div>
					</section>
				</template>
			</article>
		</UiScrollArea>
	</UiPopover>
</template>

<style scoped>
.detail {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: var(--space-3);
	padding: 16px var(--space-5);
	user-select: text;
	text-align: left;
	color: var(--text-body);
	font: var(--type-body-sm);
	overflow-wrap: anywhere;
}
.meter {
	display: flex;
	align-items: center;
	gap: var(--space-3);
}
h4,
p {
	margin: 0;
}
p {
	white-space: pre-line;
}
section {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: 8px;
}
.identity {
	position: sticky;
	top: 0;
	background: var(--surface-card);
	padding: 16px 0 12px;
	margin: -16px 0 -12px;
}

b {
	font: var(--type-mono);
	color: var(--text-strong);
	font-weight: var(--fw-bold);
}
.meter {
	justify-content: space-between;
}
.meter,
.line span,
.limits span,
.note {
	color: var(--text-muted);
}
.limits {
	display: flex;
	flex-wrap: wrap;
	gap: var(--space-3);
}
.limits div {
	display: grid;
	flex: 1 1 80px;
	gap: var(--space-1);
}
.limits b {
	font-size: var(--fs-16);
}
section,
.limits {
	padding-top: var(--space-3);
	border-top: 1px solid var(--border-subtle);
}
h4 {
	font: var(--form-control-font);
	font-weight: var(--fw-bold);
	color: var(--text-strong);
}
.with-icon {
	display: flex;
	align-items: baseline;
	gap: var(--space-2);
}
.line--labelled {
	display: grid;
	grid-template-columns: minmax(0, 42%) minmax(0, 1fr);
	gap: var(--space-3);
	align-items: baseline;
}
.line--labelled strong {
	text-align: right;
}
strong {
	font-weight: var(--fw-semibold);
	color: var(--text-strong);
}
.line--labelled .amount {
	justify-self: end;
}

.profile {
	padding: 20px 16px 16px;
	text-align: center;
	color: var(--text-muted);
	font: var(--type-caption);
}
.profile p {
	font-size: 13px;
	white-space: normal;
}
.profile p strong {
	font-weight: var(--fw-bold);
	display: block;
	text-wrap: balance;
	font-size: 14px;
	margin-top: 4px;
}
.profile .limits {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 0;
	margin-top: 3px;
	padding-top: 14px;
}
.profile .limits div {
	gap: 3px;
}
.profile .limits div + div {
	border-left: 1px solid var(--border-subtle);
}
.profile .limits strong {
	grid-row: 1;
	font: var(--type-h4);
}
</style>
