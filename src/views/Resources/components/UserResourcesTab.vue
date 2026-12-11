<script setup lang="ts">
import { resourceInterface } from '../../../interface/application'
import { computed, ref, useTemplateRef, watch } from 'vue'
import type {
	Effect,
	ItemUse,
	PendingEffectEndChange,
	Perk,
	ResourceKind,
	UserItem,
} from '../../../api-facade/contracts'
import JournalSourceLabel from '../../../components/JournalSourceLabel.vue'
import ConfirmDialog from '../../../components/ConfirmDialog.vue'
import UiBadge from '../../../components/ui/UiBadge.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiIcon from '../../../components/ui/UiIcon.vue'
import UiIconButton from '../../../components/ui/UiIconButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'
import UiUserAvatar from '../../../components/ui/UiUserAvatar.vue'
import { useJournalStore } from '../../../stores/journalStore'
import { useMembersStore } from '../../../stores/membersStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { formatMoment } from '../../../utils/format'
import { needsUseForm } from '../../../utils/itemUse'
import UseDialog, { type UseSubject } from '../../../components/UseDialog.vue'

type Props = {
	kind: ResourceKind
	/** user to select initially */
	user?: string
}

const { kind, user } = defineProps<Props>()

const journalStore = useJournalStore()
const membersStore = useMembersStore()
const resourcesStore = useResourcesStore()
const sessionStore = useSessionStore()

const emptyHints = {
	items: 'предметов',
	perks: 'перков',
	effects: 'активных эффектов',
}

const query = ref('')
const selected = ref(user ?? sessionStore.login)
const selectedName = computed(() => membersStore.nameOf(selected.value))
const inventory = useTemplateRef<InstanceType<typeof UiScrollArea>>('inventory')
const ending = ref<{ login: string; name: string; effect: Effect }>()

const confirmEnd = async () => {
	const current = ending.value
	ending.value = undefined

	if (current) await resourcesStore.endEffect(current.login, current.effect)
}
/** what the open dialog uses and what happens when it is confirmed */
const using = ref<{
	subject: UseSubject
	run: (use: ItemUse) => Promise<void>
}>()

const discarding = ref<{ login: string; item: UserItem }>()
const confirmDiscard = async () => {
	const copy = discarding.value
	discarding.value = undefined
	if (copy) await resourcesStore.discardItem(copy.login, copy.item)
}
const openItem = (item: UserItem) => {
	const login = selected.value
	using.value = {
		subject: {
			holder: login,
			title: `Использовать «${item.name}»`,
			text: item.description,
			entries: item.entries ?? [],
			applyMode: item.applyMode,
			conditions: item.conditions ?? [],
			excludeCopyId: item.id,
		},
		run: (use) => resourcesStore.useItem(login, item, use),
	}
}

/** a perk with targets or copies to pick asks first, any other is used at once */
const usePerk = (perk: Perk) => {
	const login = selected.value
	if (
		!needsUseForm(perk.abilityEntries, login, perk.abilityApplyMode ?? 'all')
	) {
		return resourcesStore.usePerk(login, perk)
	}

	using.value = {
		subject: {
			holder: login,
			title: `Использовать «${perk.name}»`,
			text: perk.description,
			entries: perk.abilityEntries ?? [],
			applyMode: perk.abilityApplyMode ?? 'all',
			conditions: [],
		},
		run: (use) => resourcesStore.usePerk(login, perk, use),
	}
}

const onConfirmUse = async (use: ItemUse) => {
	const current = using.value

	using.value = undefined

	await current?.run(use)
}

/** the end changes of the completed copies of the selected player that wait to be applied */
const pending = computed(() =>
	kind === 'effects'
		? (resourcesStore.pendingEndChanges[selected.value] ?? [])
		: [],
)

const entryTexts = (change: PendingEffectEndChange) =>
	change.entries.map((e) => e.text ?? '').filter(Boolean)

/** a change that asks nothing is applied at once, any other opens the use form */
const openApply = (change: PendingEffectEndChange) => {
	const login = selected.value
	if (!needsUseForm(change.entries, login, change.applyMode)) {
		return resourcesStore.applyEndChange(login, change)
	}

	using.value = {
		subject: {
			title: `Применить «${change.effectName}»`,
			action: 'Применить',
			text: `Эффект завершён ${formatMoment(change.completedDate)}`,
			entries: change.entries,
			applyMode: change.applyMode,
			conditions: [],
			holder: login,
		},
		run: (use) => resourcesStore.applyEndChange(login, change, use),
	}
}

watch(
	() => user,
	() => {
		selected.value = user ?? sessionStore.login
	},
)

const isMine = computed(() => selected.value === sessionStore.login)
const actReason = computed(
	() =>
		sessionStore.readOnlyReason ??
		(resourcesStore.canActFor(selected.value)
			? undefined
			: 'Действия за другого игрока доступны администратору'),
)
const discardReason = computed(
	() =>
		actReason.value ??
		(resourcesStore.canDiscard(selected.value)
			? undefined
			: 'Сброс предметов запрещён в этой партии'),
)
const endReason = computed(
	() =>
		actReason.value ??
		(resourcesStore.canEndEffect(selected.value)
			? undefined
			: 'Досрочное завершение эффектов запрещено в этой партии'),
)
const resources = computed(() => resourcesStore.byUser[selected.value])

const users = computed(() => {
	const q = query.value.trim().toLowerCase()

	return membersStore.users
		.filter(
			(p) =>
				!q ||
				p.login.toLowerCase().includes(q) ||
				membersStore.nameOf(p.login).toLowerCase().includes(q),
		)
		.map((p) => ({
			...p,
			label:
				p.login === sessionStore.login
					? `${membersStore.nameOf(p.login)} (ты)`
					: membersStore.nameOf(p.login),
			count: resourcesStore.summaries[kind]?.find((s) => s.login === p.login)
				?.count,
		}))
})

watch(
	[() => kind, () => journalStore.revision],
	() => resourcesStore.loadSummary(kind),
	{ immediate: true },
)

watch(
	[selected, () => journalStore.revision],
	() => {
		resourcesStore.loadUser(selected.value)
		if (kind === 'effects') resourcesStore.loadPendingEndChanges(selected.value)
	},
	{ immediate: true },
)

const isEmpty = computed(
	() => !!resources.value && resources.value[kind].length === 0,
)

const emptyText = computed(() =>
	isMine.value
		? `У тебя пока нет ${emptyHints[kind]}`
		: `Пока нет ${emptyHints[kind]}`,
)

watch(selected, () => inventory.value?.el?.scrollTo(0, 0), { flush: 'post' })
</script>

<template>
	<div class="layout">
		<div class="panel">
			<span class="label">Игроки</span>
			<UiInput
				v-model="query"
				compact
				placeholder="Найти…"
				icon="search"
				aria-label="Поиск по игрокам"
			/>

			<UiScrollArea class="users">
				<button
					v-for="p in users"
					:key="p.login"
					class="user"
					type="button"
					:title="p.label"
					:aria-pressed="p.login === selected"
					@click="selected = p.login"
				>
					<UiUserAvatar
						:name="membersStore.nameOf(p.login)"
						:color="p.color"
						:src="p.avatarUrl"
						:size="22"
					/>
					<span class="user__name">{{ p.label }}</span>
					<span class="user__count">{{ p.count }}</span>
				</button>
				<p v-if="!users.length" class="user-empty" role="status">
					Игроки не найдены
				</p>
			</UiScrollArea>
		</div>

		<UiScrollArea
			ref="inventory"
			class="content"
			role="region"
			tabindex="0"
			:aria-label="selectedName"
		>
			<div class="who">
				<UiUserAvatar
					:name="selectedName"
					:color="membersStore.colorOf(selected)"
					:src="membersStore.avatarOf(selected)"
					:size="36"
				/>
				<h2 class="who__name">{{ selectedName }}</h2>
			</div>

			<div v-if="kind === 'items'" class="cards">
				<div v-for="item in resources?.items" :key="item.id" class="card">
					<div class="card__head">
						<span class="card__title" :title="item.name">{{ item.name }}</span>
					</div>
					<span class="card__text">{{ item.description }}</span>
					<span class="card__meta">
						<span>Использований</span>
						<span class="card__meta-value"
							>{{ item.usesLeft }} из {{ item.usesMax }}</span
						>
					</span>
					<UiButton
						class="card__use"
						variant="outline"
						size="sm"
						:title="actReason"
						:disabled="!!actReason || item.usesLeft === 0"
						@click="openItem(item)"
					>
						Использовать </UiButton
					><UiButton
						variant="outline"
						size="sm"
						:title="discardReason"
						:disabled="!!discardReason"
						@click="discarding = { login: selected, item }"
						>Сбросить</UiButton
					>
				</div>
			</div>

			<div v-else-if="kind === 'perks'" class="cards">
				<div v-for="perk in resources?.perks" :key="perk.id" class="card">
					<span class="card__title" :title="perk.name">{{ perk.name }}</span>

					<div class="effect">
						<div class="effect__head">
							<span class="effect__label">
								<UiIcon name="sparkles" :size="14" />
								Что даёт
							</span>
							<UiBadge :tone="perk.kind === 'active' ? 'accent' : 'neutral'">
								{{ perk.kind === 'active' ? 'активный' : 'пассивный' }}
							</UiBadge>
						</div>
						<span class="effect__text">{{ perk.description }}</span>
						<span
							v-for="modifier in perk.modifiers"
							:key="modifier"
							class="effect__text"
						>
							{{ modifier }}
						</span>
						<span v-if="perk.kind === 'active'" class="effect__uses">
							<span>Использований</span>
							<span class="card__meta-value"
								>{{ perk.usesLeft }} из {{ perk.usesMax }}</span
							>
						</span>
					</div>

					<UiButton
						v-if="perk.kind === 'active'"
						class="card__use"
						variant="outline"
						size="sm"
						:title="actReason"
						:disabled="!!actReason || !perk.usesLeft"
						@click="usePerk(perk)"
					>
						Использовать
					</UiButton>
				</div>
			</div>

			<template v-else>
				<div v-if="pending.length" class="pending">
					<span class="label">Ожидают применения</span>
					<div class="cards">
						<div v-for="change in pending" :key="change.id" class="card">
							<div class="card__head">
								<span class="card__title" :title="change.effectName">{{
									change.effectName
								}}</span>
								<UiBadge v-if="change.isManualChange" tone="neutral">
									ручное изменение
								</UiBadge>
							</div>
							<span
								v-for="(text, i) in entryTexts(change)"
								:key="i"
								class="card__desc"
							>
								{{ text }}
							</span>

							<div class="card__footer">
								<span class="term">
									<UiIcon name="clock" :size="14" />
									завершён {{ formatMoment(change.completedDate) }}
								</span>
							</div>
							<UiButton
								v-if="resourcesStore.canApplyEndChange(selected)"
								class="card__use"
								variant="outline"
								size="sm"
								:disabled="
									sessionStore.isReadOnly || resourcesStore.applyingEndChange
								"
								@click="openApply(change)"
							>
								Применить
							</UiButton>
						</div>
					</div>
				</div>

				<div class="cards">
					<div
						v-for="effect in resources?.effects"
						:key="effect.id"
						class="card"
					>
						<div class="card__head">
							<span class="card__title" :title="effect.name">{{
								effect.name
							}}</span>
							<UiIconButton
								:title="endReason ?? 'Завершить эффект'"
								class="card__end"
								icon="x"
								size="sm"
								label="Завершить эффект"
								:disabled="!!endReason || resourcesStore.endingEffect"
								@click="
									ending = {
										login: selected,
										name: membersStore.nameOf(selected),
										effect,
									}
								"
							/>
						</div>
						<span class="card__desc">{{ effect.description }}</span>
						<JournalSourceLabel class="card__source" :source="effect.source" />

						<div class="card__footer">
							<span v-if="effect.remainingTime !== null" class="term">
								<UiIcon name="clock" :size="14" />
								осталось {{ resourcesStore.effectTimeLeft(selected, effect) }}
							</span>
							<span v-else class="term">
								<UiIcon name="infinity" :size="14" />
								без срока
							</span>
						</div>
					</div>
				</div>
			</template>

			<div v-if="isEmpty" class="empty" role="status">{{ emptyText }}</div>
		</UiScrollArea>
	</div>

	<UseDialog
		:location="
			kind === 'items'
				? resourceInterface.items.children.use
				: kind === 'perks'
					? resourceInterface.perks.children.use
					: resourceInterface.effects.children.changes
		"
		:subject="sessionStore.isReadOnly ? undefined : using?.subject"
		@close="using = undefined"
		@confirm="onConfirmUse"
	/>
	<ConfirmDialog
		:location="resourceInterface.items.children.discard"
		:open="!!discarding && resourcesStore.canDiscard(discarding.login)"
		:text="
			discarding
				? `«${discarding.item.name}» исчезнет без применения у игрока ${membersStore.nameOf(discarding.login)}.`
				: ''
		"
		ok-label="Сбросить"
		@close="discarding = undefined"
		@confirm="confirmDiscard"
	/>
	<ConfirmDialog
		:location="resourceInterface.effects.children.end"
		:open="!sessionStore.isReadOnly && !!ending"
		:text="
			ending
				? `Завершить эффект «${ending.effect.name}» у игрока ${ending.name}? Применятся настроенные последствия завершения.`
				: ''
		"
		ok-label="Завершить"
		@close="ending = undefined"
		@confirm="confirmEnd"
	/>
</template>

<style scoped>
.layout {
	display: grid;
	flex: 1;
	grid-template: minmax(0, 1fr) / 244px minmax(0, 1fr);
	align-items: start;
	gap: var(--space-4);
	min-height: 0;
}

.panel {
	display: flex;
	flex-direction: column;
	gap: var(--space-3);
	min-height: 0;
	max-height: 100%;
	padding: var(--space-4);
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.label {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.users {
	display: flex;
	flex-direction: column;
	gap: 2px;
}

.user {
	position: relative;
	display: flex;
	align-items: center;
	flex: none;
	gap: var(--space-2);
	min-height: var(--form-control-height);
	padding: var(--space-1) var(--space-3);
	font: var(--type-body-sm);
	text-align: left;
	color: var(--text-strong);
	border-radius: var(--radius-sm);
	cursor: pointer;
}

.user:hover {
	background: var(--surface-sunken);
}

.user[aria-pressed='true'] {
	background: var(--accent-soft);
	font-weight: var(--fw-semibold);
}

.user[aria-pressed='true']::before {
	position: absolute;
	inset: 20% auto 20% 0;
	width: 3px;
	border-radius: var(--radius-xs);
	background: var(--accent);
	content: '';
}

.user__name {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.user-empty {
	margin: 0;
	padding: var(--space-2) var(--space-3);
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.user__count {
	font: 600 13px / 1 var(--font-mono);
	color: var(--text-muted);
}

.content {
	display: flex;
	flex-direction: column;
	align-self: stretch;
	gap: var(--space-4);
	min-width: 0;
}

.pending {
	display: flex;
	flex-direction: column;
	gap: var(--space-3);
}

.who {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--space-3);
	min-height: var(--table-title-height);
	padding-inline: var(--space-4);
}

.who__name {
	margin: 0;
	font: var(--type-h3);
	letter-spacing: var(--tracking-display);
	color: var(--text-strong);
	overflow-wrap: anywhere;
}

.cards {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(204px, 100%), 1fr));
	gap: var(--space-4);
}

.card {
	display: flex;
	flex-direction: column;
	gap: 8px;
	padding: 16px;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.card__head {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 8px;
}

.card__title {
	min-width: 0;
	overflow-wrap: anywhere;
	font: var(--type-h4);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
}

.card .card__end {
	flex: none;
	margin-left: auto;
	color: var(--text-muted);
}

.card__text {
	flex: 1;
	font: var(--type-body-sm);
	color: var(--text-muted);
	text-wrap: pretty;
}

.card__desc {
	font: var(--type-body-sm);
	color: var(--text-body);
	text-wrap: pretty;
}

.card__source {
	flex: 1;
}

.card__meta {
	display: flex;
	justify-content: space-between;
	align-items: baseline;
	gap: 8px;
	font: var(--type-caption);
	color: var(--text-muted);
}

.card__text + .card__meta {
	padding-top: 8px;
	border-top: 1px solid var(--border-subtle);
}

.card__meta-value {
	font: var(--type-mono);
	color: var(--text-strong);
	white-space: nowrap;
}

.card .card__use {
	width: 100%;
}

.effect {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 6px;
	padding: 12px;
	background: var(--surface-sunken);
	border-radius: var(--radius-md);
}

.effect__head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
}

.effect__label {
	display: flex;
	align-items: center;
	gap: 6px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.effect__text {
	font: var(--type-body-sm);
	color: var(--text-muted);
	text-wrap: pretty;
}

.effect__uses {
	display: flex;
	justify-content: space-between;
	gap: 8px;
	padding-top: 8px;
	font: var(--type-caption);
	color: var(--text-muted);
	border-top: 1px solid var(--border-default);
}

.card__footer {
	display: flex;
	flex-direction: column;
	gap: 6px;
	padding-top: 8px;
	border-top: 1px solid var(--border-subtle);
}

.term {
	display: flex;
	align-items: center;
	gap: 6px;
	font: 600 13px / 1.4 var(--font-body);
	color: var(--text-strong);
}

.empty {
	padding: var(--space-4) var(--space-5);
	font: var(--type-body-sm);
	color: var(--text-muted);
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
}
</style>
