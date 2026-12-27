import { RouteName } from '../router/routeNames.ts'
import type { InterfaceLocation } from './locations'

export const accountInterface = {
	label: 'Меню пользователя',
	children: {
		notifications: { label: 'Уведомления' },
		settings: {
			label: 'Настройки пользователя',
			children: {
				appearance: { label: 'Интерфейс' },
				timerSound: { label: 'Настройки таймера', title: 'Таймер' },
				wheelSound: {
					label: 'Настройки колеса',
					title: 'Колесо',
					children: {
						format: { label: 'Формат колеса' },
						tick: { label: 'Звуки движения колеса' },
						track: { label: 'Музыка прокрута' },
						charge: { label: 'Звук заряда' },
						release: { label: 'Звук запуска' },
						award: { label: 'Звук результата' },
					},
				},
				about: { label: 'О приложении' },
			},
		},
	},
}

export const partyInterface = {
	label: 'Общее меню',
	children: {
		account: accountInterface,
		resources: { label: 'Ресурсы игрока' },
		miniTimer: { label: 'Мини-режим' },
		startBanner: {
			label: 'Доступ к партии',
			children: { roster: { label: 'Участники' } },
		},
		replaceManual: {
			label: 'Замена черновика',
			title: 'Заменить ручное изменение?',
		},
	},
}

const inventoryBlocks = {
	filters: { label: 'Фильтры ресурсов' },
	card: { label: 'Карточка ресурса' },
}

export const resourceInterface = {
	points: {
		label: 'Очки',
		icon: 'points-stack',
		children: {
			filters: { label: 'Фильтры личных очков' },
			card: { label: 'Карточка личных очков' },
			ranking: { label: 'Рейтинг по очкам', title: 'Рейтинг' },
		},
	},
	shared: {
		label: 'Общие очки',
		icon: 'shared-points',
		children: {
			filters: { label: 'Фильтры общих очков' },
			card: { label: 'Карточка общих очков' },
		},
	},
	items: {
		label: 'Предметы',
		icon: 'item-potion',
		children: {
			...inventoryBlocks,
			use: { label: 'Использование предмета' },
			discard: { label: 'Удаление предмета', title: 'Удалить предмет?' },
		},
	},
	perks: {
		label: 'Перки',
		icon: 'perk-wing',
		children: { ...inventoryBlocks, use: { label: 'Применение перка' } },
	},
	effects: {
		label: 'Эффекты',
		icon: 'effect-hourglass',
		children: {
			...inventoryBlocks,
			active: { label: 'Активные эффекты' },
			pending: { label: 'Ожидающие' },
			end: { label: 'Завершение эффекта', title: 'Завершить эффект?' },
			changes: { label: 'Изменения завершения эффекта' },
		},
	},
}

export const currentGameInterface = {
	label: 'Текущая игра',
	children: {
		reward: { label: 'Награда за прохождение' },
		timer: {
			label: 'Таймер',
			children: { reward: { label: 'Награда за таймер' } },
		},
	},
}

export const playerInterface = {
	points: { label: resourceInterface.points.label },
	items: { label: resourceInterface.items.label },
	perks: { label: resourceInterface.perks.label },
	effects: { label: resourceInterface.effects.label },
	events: { label: 'Недавние события' },
}

export const paymentInterface = { label: 'Чем заплатить' }
export const spinCostInterface = { label: 'Цена прокрута' }
const leaveParty = { label: 'Выход из партии', title: 'Выйти из партии?' }
const transferCreator = {
	label: 'Передача роли создателя',
	title: 'Передать роль создателя?',
}

export const catalogInterface = {
	filters: { label: 'Фильтры каталога' },
	card: { label: 'Карточка записи' },
	points: playerInterface.points,
	shared: resourceInterface.shared,
	items: playerInterface.items,
	perks: playerInterface.perks,
	effects: playerInterface.effects,
	wheel: {
		label: 'Колесо',
		children: {
			changes: { label: 'Пункты' },
			games: { label: 'Игры' },
			groups: { label: 'Группы' },
		},
	},
}

export const actionPages = {
	add: { label: 'Что добавить?' },
	action: { label: 'Обязательное действие' },
	group: { label: 'Группа', children: { option: { label: 'Вариант' } } },
	removeChoice: { label: 'Подтверждение удаления' },
}
export const rewardEntryPage = { label: 'Изменение награды' }
export const eventPage = { label: 'Событие' }
export const conditionPages = {
	condition: eventPage,
	time: { label: 'Время действия' },
	addCondition: { label: 'Добавить условие' },
	conditionGroup: { label: 'Группа условий' },
}
export const perkPages = {
	modifiers: {
		label: 'Пока перк у игрока',
		children: { modifier: { label: 'Изменение очков' } },
	},
	limit: { label: 'Применения и заряды' },
	trigger: eventPage,
}
export const actionWindows = {
	...actionPages,
	preview: { label: 'Как у игрока' },
}

const basic = { label: 'Основное' }

export const catalogEditors = {
	'point-types': { label: 'Тип очков', title: 'Новый тип очков' },
	items: {
		label: 'Предмет',
		title: 'Новый предмет',
		children: {
			basic,
			actions: { label: 'Действия', children: actionWindows },
		},
	},
	perks: {
		label: 'Перк',
		title: 'Новый перк',
		children: {
			basic,
			modifiers: perkPages.modifiers,
			ability: {
				label: 'Способность',
				children: {
					...actionWindows,
					limit: perkPages.limit,
					trigger: eventPage,
				},
			},
		},
	},
	effects: {
		label: 'Эффект',
		title: 'Новый эффект',
		children: {
			basic,
			counter: {
				label: 'Условия завершения',
				children: { ...conditionPages, removeChoice: actionPages.removeChoice },
			},
			end: { label: 'Изменения при завершении', children: actionWindows },
		},
	},
}

export const catalogCardInterface = { label: 'Карточка записи' }

const accountPage = <T extends Record<string, InterfaceLocation>>(
	label: string,
	children: T,
) => ({ label, children: { ...children, account: accountInterface } })

const partyPage = <T extends Record<string, InterfaceLocation>>(
	label: string,
	children: T,
) => ({ label, children: { ...children, layout: partyInterface } })

const discardTitle = 'Закрыть без сохранения?'

export const adminNavigation = {
	openTab: { label: 'Открыть вкладку' },
	closeTab: { label: 'Закрыть вкладку', title: discardTitle },
}

export const discardEditor = {
	label: 'Отмена изменений',
	title: discardTitle,
}

const adminPage = <T extends Record<string, InterfaceLocation>>(
	title: string,
	children: T,
) => ({
	...partyPage(`Админка: ${title.toLowerCase()}`, {
		...adminNavigation,
		...children,
	}),
	title,
})

const adminEditorPage = <T extends Record<string, InterfaceLocation>>(
	title: string,
	children: T,
) => adminPage(title, { discardEditor, ...children })

export const interfacePages = {
	[RouteName.Home]: partyPage('Главная', {
		currentGame: currentGameInterface,
		...playerInterface,
	}),
	[RouteName.Games]: partyPage('Игры', {
		wishlist: {
			label: 'Список желаемого',
			children: {
				add: { label: 'Добавление игры', title: 'Добавить игру' },
				rename: { label: 'Изменение названия игры' },
			},
		},
		completed: {
			label: 'Пройденные',
			children: { review: { label: 'Отзыв об игре' } },
		},
	}),
	[RouteName.Wheel]: partyPage('Колесо', {
		...catalogInterface.wheel.children,
		display: { label: 'Поле колеса' },
		result: { label: 'Применение результата' },
		cost: spinCostInterface,
		payment: paymentInterface,
	}),
	[RouteName.Users]: partyPage('Участники', {
		filters: { label: 'Фильтры участников' },
		list: { label: 'Список участников' },
	}),
	[RouteName.UserDetail]: partyPage('Профиль участника', {
		...playerInterface,
		currentGame: { label: currentGameInterface.label },
		avatar: { label: 'Просмотр аватара' },
	}),
	[RouteName.Resources]: partyPage('Ресурсы', resourceInterface),
	[RouteName.History]: partyPage('История', {
		filters: { label: 'Фильтры истории' },
		feed: { label: 'Лента событий' },
		chain: {
			label: 'Цепочка событий',
			children: { details: { label: 'Детали события' } },
		},
	}),
	[RouteName.Exchanges]: partyPage('Обмены', {
		filters: { label: 'Фильтры обменов' },
		list: { label: 'Список обменов' },
		preview: { label: 'Предпросмотр обмена' },
		actions: { label: 'Выбор ресурсов обмена' },
		exchange: { label: 'Обмен', title: 'Подтвердить обмен?' },
		payment: paymentInterface,
	}),
	[RouteName.Catalog]: partyPage('Каталог', catalogInterface),
	[RouteName.Manual]: partyPage('Ручное изменение', {
		sources: { label: 'Исходные события' },
		changes: { label: 'Изменения' },
	}),
	[RouteName.Admin]: partyPage('Панель админа', {}),
	[RouteName.AdminCatalogPoints]: adminEditorPage('Очки', {
		entry: catalogEditors['point-types'],
		card: catalogCardInterface,
	}),
	[RouteName.AdminCatalogShared]: adminEditorPage('Общие очки', {
		entry: catalogEditors['point-types'],
		card: catalogCardInterface,
	}),
	[RouteName.AdminCatalogItems]: adminEditorPage('Предметы', {
		entry: catalogEditors.items,
		card: catalogCardInterface,
	}),
	[RouteName.AdminCatalogPerks]: adminEditorPage('Перки', {
		entry: catalogEditors.perks,
		card: catalogCardInterface,
	}),
	[RouteName.AdminCatalogEffects]: adminEditorPage('Эффекты', {
		entry: catalogEditors.effects,
		card: catalogCardInterface,
	}),
	[RouteName.AdminExchanges]: adminEditorPage('Обмены', {
		entry: {
			label: 'Обмен',
			title: 'Новый обмен',
			children: {
				basic,
				source: {
					label: 'Стоимость',
					children: actionPages,
				},
				target: {
					label: 'Результат',
					children: actionPages,
				},
				preview: actionWindows.preview,
			},
		},
	}),
	[RouteName.AdminWheel]: adminEditorPage('Колесо', {
		changes: catalogInterface.wheel.children.changes,
		games: catalogInterface.wheel.children.games,
		changeGroups: { label: 'Группы пунктов' },
		gameGroups: { label: 'Группы игр' },
		addGroup: { label: 'Добавление группы', title: 'Новая группа' },
		editGroup: { label: 'Настройки группы', title: 'Изменить группу' },
		filters: catalogInterface.filters,
		card: catalogInterface.card,
		entry: {
			label: 'Пункт колеса',
			title: 'Новый пункт',
			children: {
				basic,
				result: { label: 'Результат', children: actionWindows },
			},
		},
		game: { label: 'Игра колеса' },
		removeGroup: { label: 'Удаление группы' },
		removeEntry: { label: 'Удаление пункта', title: 'Удалить пункт?' },
		removeGame: { label: 'Удаление игры', title: 'Убрать игру из списка?' },
	}),
	[RouteName.AdminRewards]: adminEditorPage('Награды', {
		entry: {
			label: 'Правило награды',
			title: 'Новая награда',
			children: {
				trigger: eventPage,
				entries: {
					label: 'Состав награды',
					children: { rewardEntry: rewardEntryPage },
				},
				preview: actionWindows.preview,
			},
		},
		remove: { label: 'Удаление правила награды', title: 'Удалить правило?' },
	}),
	[RouteName.AdminConditions]: adminEditorPage('Условия', {
		entry: { label: 'Условие', title: 'Новое условие' },
		remove: { label: 'Удаление условия', title: 'Удалить условие?' },
	}),
	[RouteName.AdminConditionalGrants]: adminEditorPage('Выдачи', {
		entry: { label: 'Выдача', title: 'Новая выдача' },
		remove: { label: 'Удаление выдачи', title: 'Удалить выдачу?' },
	}),
	[RouteName.AdminMembers]: adminEditorPage('Участники и права', {
		add: { label: 'Добавление участника', title: 'Добавить участника' },
		edit: { label: 'Изменение участника' },
		transferCreator,
		leave: leaveParty,
		remove: { label: 'Удаление участника' },
	}),
	[RouteName.AdminParameters]: adminPage('Системные параметры', {
		filters: { label: 'Фильтры параметров' },
		list: { label: 'Параметры партии' },
		entry: { label: 'Системный параметр', title: 'Параметр' },
	}),
	[RouteName.Parties]: accountPage('Партии', {
		create: { label: 'Создание партии', title: 'Новая партия' },
		edit: { label: 'Изменение партии' },
		transferCreator,
		leave: leaveParty,
		clear: { label: 'Очистка партии' },
		remove: { label: 'Удаление партии' },
	}),
	[RouteName.Feedback]: accountPage('Обратная связь', {
		write: { label: 'Новое обращение' },
	}),
	[RouteName.Login]: {
		label: 'Вход',
		children: {
			login: { label: 'Вход' },
			register: { label: 'Регистрация' },
		},
	},
} satisfies Record<Exclude<RouteName, RouteName.Root>, InterfaceLocation>

export const catalogPageNames = {
	points: RouteName.AdminCatalogPoints,
	shared: RouteName.AdminCatalogShared,
	items: RouteName.AdminCatalogItems,
	perks: RouteName.AdminCatalogPerks,
	effects: RouteName.AdminCatalogEffects,
} as const
