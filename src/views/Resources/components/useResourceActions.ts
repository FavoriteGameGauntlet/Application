import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import type { ItemUse, UserItem } from '../../../api-facade/contracts'
import type { RowMenuItems } from '../../../components/ui/UiRowMenu.vue'
import type { UseSubject } from '../../../components/UseDialog.vue'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { formatMoment } from '../../../utils/format'
import { needsUseForm } from '../../../utils/itemUse'
import { rowCard, type ResourceRow } from './resourceRows'

type Command = 'use' | 'discard' | 'end' | 'apply'
type Action = { command: Command; row: ResourceRow; itemId?: number }

export function useResourceActions(
	user: Ref<string>,
	rows: Ref<ResourceRow[]>,
) {
	const session = useSessionStore()
	const store = useResourcesStore()
	const busy = ref(false)
	const dialog = shallowRef<Action>()
	const chosenId = ref<number>()
	const itemGroup = computed(() =>
		dialog.value?.row.kind === 'items' ? dialog.value.row : undefined,
	)
	const chosenItem = computed(() =>
		itemGroup.value?.copies.find((i) => i.id === chosenId.value),
	)
	const choosing = computed(() => dialog.value?.itemId === undefined)
	const closeDialog = () => {
		dialog.value = undefined
		chosenId.value = undefined
	}

	function reason(command: Command, row: ResourceRow, item?: UserItem) {
		if (session.readOnlyReason) return session.readOnlyReason
		if (!store.canActFor(user.value))
			return 'Действия за другого игрока доступны администратору'
		if (busy.value) return 'Действие выполняется'
		if (command === 'discard' && !store.canDiscard(user.value))
			return 'В этой партии нельзя удалять предметы'
		if (command === 'end') {
			if (!store.canEndEffect(user.value))
				return 'Досрочное завершение эффектов запрещено в этой партии'
			if (store.endingEffect) return 'Эффект завершается'
		}
		if (
			command === 'apply' &&
			(!store.canApplyEndChange(user.value) || store.applyingEndChange)
		)
			return 'Изменение недоступно'
		if (command === 'use') {
			if (
				row.kind === 'items' &&
				!(item ? item.usesLeft > 0 : row.copies.some((i) => i.usesLeft > 0))
			)
				return 'Нет применений'
			if (
				row.kind === 'perks' &&
				(row.perk.usesLeft === 0 ||
					(row.perk.usesMax !== undefined && row.perk.usesLeft === undefined))
			)
				return 'Нет применений'
		}
	}

	async function run(action: Action, use?: ItemUse) {
		const { command, row, itemId } = action
		const login = user.value
		const current = rows.value.find(
			(r) => r.kind === row.kind && r.id === row.id,
		)
		if (!current) return
		const item =
			current.kind === 'items'
				? current.copies.find((i) => i.id === itemId)
				: undefined
		if (reason(command, current, item)) return
		busy.value = true
		try {
			switch (current.kind) {
				case 'items':
					if (!item) return
					if (command === 'discard') await store.discardItem(login, item)
					else await store.useItem(login, item, use)
					break
				case 'perks':
					await store.usePerk(login, current.perk, use)
					break
				case 'effects':
					await store.endEffect(login, current.effect)
					break
				case 'pending':
					await store.applyEndChange(login, current.change, use)
					break
			}
		} finally {
			busy.value = false
		}
	}

	function start(command: Command, row: ResourceRow, item?: UserItem) {
		if (dialog.value || reason(command, row, item)) return
		if (
			command === 'use' &&
			item &&
			!needsUseForm(item.entries, item.applyMode)
		) {
			void run({ command, row, itemId: item.id }, {})
			return
		}
		if (
			(row.kind === 'perks' &&
				!needsUseForm(
					row.perk.ability?.entries,
					row.perk.ability?.applyMode ?? 'all',
				)) ||
			(row.kind === 'pending' &&
				!needsUseForm(row.change.entries, row.change.applyMode))
		) {
			void run({ command, row })
			return
		}
		chosenId.value = item?.id
		dialog.value = { command, row, itemId: item?.id }
	}

	function commands(
		row: ResourceRow,
		fromDetails = false,
		selectedId?: number,
	): RowMenuItems | undefined {
		const copies = row.kind === 'items' ? row.copies : []
		const item =
			copies.length === 1
				? copies[0]
				: copies.find((copy) => copy.id === selectedId)
		const action = (
			command: Command,
			label: string,
			icon: string,
			danger = false,
		) => ({
			label,
			icon,
			danger,
			disabledReason:
				reason(command, row, item) ??
				(fromDetails && row.kind === 'items' && !item
					? 'Выбери экземпляр предмета'
					: undefined),
			select: () => start(command, row, item),
		})
		switch (row.kind) {
			case 'items':
				return [
					action('use', 'Использовать', 'play'),
					action(
						'discard',
						fromDetails ? 'Удалить предмет' : 'Удалить',
						'trash-2',
						true,
					),
				]
			case 'perks':
				return row.perk.kind === 'passive'
					? undefined
					: [action('use', 'Использовать', 'play')]
			case 'effects':
				return [
					action(
						'end',
						fromDetails ? 'Завершить эффект' : 'Завершить',
						'trash-2',
						true,
					),
				]
			case 'pending':
				return [action('apply', 'Применить', 'play')]
		}
	}

	const subject = computed<UseSubject | undefined>(() => {
		const action = dialog.value
		if (!action || action.command === 'discard' || action.command === 'end')
			return
		const { row } = action
		const base = {
			resource: rowCard(row),
			holder: user.value,
			title: 'Использовать «' + row.name + '»',

			text: row.description,
		}
		switch (row.kind) {
			case 'items': {
				const item = chosenItem.value
				return {
					...base,
					text: item?.entries?.length ? '' : row.description,
					entries: item?.entries ?? [],
					applyMode: item?.applyMode ?? 'all',
					allowActionSkips: item?.allowActionSkips,
					skipMissingRemovals: item?.skipMissingRemovals,

					excludeCopyId: item?.id,
				}
			}
			case 'perks':
				return {
					...base,
					entries: row.perk.ability?.entries ?? [],
					applyMode: row.perk.ability?.applyMode ?? 'all',
					allowActionSkips: row.perk.ability?.allowActionSkips,
					skipMissingRemovals: row.perk.ability?.skipMissingRemovals,
				}
			case 'pending':
				return {
					...base,
					title: 'Применить «' + row.name + '»',
					action: 'Применить',
					text: 'Эффект завершён ' + formatMoment(row.change.completedDate),
					entries: row.change.entries,
					applyMode: row.change.applyMode,
					allowActionSkips: row.change.allowActionSkips,
					skipMissingRemovals: row.change.skipMissingRemovals,
				}
		}
	})

	const blocked = computed(() => {
		const action = dialog.value
		if (!action) return true
		return (
			!!reason(action.command, action.row, chosenItem.value) ||
			(!!itemGroup.value && !chosenItem.value)
		)
	})
	function confirm(use?: ItemUse) {
		const action = dialog.value
		if (!action || blocked.value) return
		const itemId = chosenId.value
		closeDialog()
		void run({ ...action, itemId }, use)
	}
	watch(rows, (list) => {
		const row = dialog.value?.row
		if (!row) return
		const current = list.find((r) => r.id === row.id && r.kind === row.kind)
		if (
			!current ||
			(current.kind === 'items' &&
				chosenId.value !== undefined &&
				!current.copies.some((i) => i.id === chosenId.value))
		)
			closeDialog()
	})
	return {
		commands,
		dialog,
		closeDialog,
		subject,
		confirm,
		blocked,
		itemGroup,
		choosing,
		chosenId,
	}
}
