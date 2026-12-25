import type { ApiError, PointType, SystemParameter } from './contracts'
import { formatBounds, formatSpanExact } from '../utils/format'
import { pointUnit } from '../utils/formatResource'
import { quantity } from '../utils/quantity'

export type ErrorDetails = {
	name?: string
	requiredPoints?: number
	limit?: number
	spentSeconds?: number
	minimumSeconds?: number
	maximumSeconds?: number
	remainingSeconds?: number
	minimum?: number
	maximum?: number
	value?: number
	valueType?: string
	timerState?: string
	gameGroup?: boolean
}

export type ErrorBody = ApiError & {
	details?: ErrorDetails
}

type Labels = {
	points?: PointType[]
	parameters?: SystemParameter[]
}

type Explanation = string | ((details: ErrorDetails, labels: Labels) => string)

const named = (label: string, name?: string) =>
	name ? `${label} «${name}»` : label
const bounds = ({ minimum, maximum }: ErrorDetails) =>
	minimum == null && maximum == null
		? ''
		: ' ' + formatBounds(minimum ?? null, maximum ?? null)

const modifier = (kind: string) => (d: ErrorDetails) =>
	`Для модификатора ${kind} укажи ненулевое число${bounds(d)}.`

export const duplicateRewardMessage =
	'Для этого события с таким уточнением уже есть правило награды.'

const messages: Record<string, Explanation> = {
	COOKIE_NOT_FOUND: 'Войди в аккаунт, чтобы продолжить.',
	ACTIVE_SESSION_NOT_FOUND: 'Сессия истекла. Войди снова.',
	SESSION_ALREADY_EXISTS:
		'Уже есть активная сессия. Выйди из аккаунта и войди снова.',
	WRONG_AUTH_DATA: 'Неправильный логин или пароль.',
	USER_EMAIL_ALREADY_EXISTS: 'Эта почта уже зарегистрирована.',
	USER_NAME_ALREADY_EXISTS: 'Этот логин уже занят.',
	USER_LOGIN_NOT_FOUND: ({ name }) =>
		`${named('Пользователь', name)} не найден.`,
	NOT_ADMIN: 'Это действие доступно только администраторам партии.',
	NOT_PARTY_CREATOR: 'Это действие доступно только создателю партии.',
	ACTING_FOR_OTHERS_ADMIN_ONLY:
		'В этой партии действовать за других могут только администраторы.',
	GRANTS_ADMIN_ONLY:
		'В этой партии выдавать ресурсы вручную могут только администраторы.',
	AVATAR_INVALID:
		'Не удалось загрузить аватар. Проверь формат и размер изображения.',
	PARTY_NOT_FOUND: 'Партия удалена или у тебя больше нет к ней доступа.',
	PARTY_DATES_INVALID: 'Дата окончания партии должна быть позже даты начала.',
	PARTY_CREATOR_MUST_TRANSFER:
		'Перед выходом передай роль создателя другому участнику.',
	PARTY_CREATOR_PROTECTED:
		'Чтобы сменить создателя, передай его роль другому участнику.',
	PARTY_CREATOR_TRANSFER_TO_SELF:
		'Выбери другого участника для передачи роли создателя.',
	PARTY_PAUSED: 'Только просмотр',
	PARTY_READ_BEFORE_START_DISABLED: 'Просмотр станет доступен после старта.',
	PARTY_WRITE_BEFORE_START_DISABLED: 'Изменения станут доступны после старта.',
	MEMBER_ALREADY_EXISTS: 'Пользователь уже участвует в партии.',
	MEMBER_ALREADY_REMOVED: 'Участник уже вышел из партии.',
	MEMBER_NOT_FOUND: 'Пользователь не участвует в этой партии.',
	MEMBER_NOT_REMOVED: 'Участник уже в партии. Восстанавливать его не нужно.',
	MEMBERS_LIMIT: ({ limit }) =>
		limit == null
			? 'В партии нет свободных мест.'
			: `В партии уже ${quantity(limit, 'участник')}. Свободных мест нет.`,
	SYSTEM_PARAMETER_NOT_FOUND: 'Параметр партии не найден.',
	SYSTEM_PARAMETER_INVALID_VALUE: (d, { parameters }) => {
		const label = named(
			'параметра',
			parameters?.find((p) => p.code === d.name)?.name,
		)
		if (d.valueType === 'bool')
			return `Для ${label} выбери «Включено» или «Выключено».`
		if (d.valueType === 'int')
			return `Для ${label} укажи целое число${bounds(d)}.`
		return `Проверь значение ${label}.`
	},

	CURRENT_GAME_NOT_FOUND: 'Сейчас нет активной игры. Выбери игру на колесе.',
	CURRENT_GAME_ALREADY_EXISTS: 'Сначала закончи текущую игру.',
	INCORRECT_CURRENT_GAME_ACTION:
		'Для текущей игры доступны завершение, отмена и перевыбор.',
	GAME_NOT_FOUND: 'Игра не найдена в этой партии.',
	GAME_ALREADY_PICKED: ({ name }) =>
		`${named('Игра', name)} уже выпадала. Выбери другую.`,
	GAME_CANCEL_DISABLED: 'В этой партии нельзя отменять игру.',
	GAME_REROLL_DISABLED: 'В этой партии нельзя перевыбирать игру.',
	GAME_REVIEWS_HIDDEN: 'Отзывы других участников скрыты в этой партии.',
	GAME_REVIEW_NOT_FOUND: 'Участник ещё не оставил отзыв об этой игре.',
	PLAYED_GAME_NOT_FOUND: 'Оценить можно только пройденную или отменённую игру.',
	GAME_TIME_SPENT_TOO_SHORT: ({ minimumSeconds, spentSeconds }) => {
		if (minimumSeconds == null)
			return 'Пока недостаточно игрового времени для завершения игры.'
		const goal = `Для завершения игры нужно сыграть хотя бы ${formatSpanExact(minimumSeconds)}.`
		return spentSeconds == null
			? goal
			: `${goal} Сыграно ${formatSpanExact(spentSeconds)}.`
	},
	WISHLIST_ADD_FOR_OTHERS_NOT_ALLOWED:
		'Добавлять игры в чужой список желаемого могут только администраторы.',
	WISHLIST_EDIT_FOR_OTHERS_NOT_ALLOWED:
		'Менять названия игр в чужом списке могут только администраторы.',
	WISHLIST_EDIT_DISABLED:
		'В этой партии переименовывать игры могут только администраторы.',
	WISHLIST_REMOVE_DISABLED:
		'В этой партии удалять игры из списка могут только администраторы.',
	WISHLIST_FULL: ({ limit }) =>
		limit == null
			? 'Список желаемого заполнен.'
			: `Список желаемого заполнен. Лимит составляет ${quantity(limit, 'игра')}.`,
	WISHLIST_GAME_ALREADY_EXISTS: ({ name }) =>
		`${named('Игра', name)} уже есть в списке желаемого.`,
	WISHLIST_GAME_NOT_FOUND: 'Игра не найдена в списке желаемого.',
	CURRENT_TIMER_ALREADY_EXISTS: 'У текущей игры уже есть таймер.',
	CURRENT_TIMER_NOT_FOUND: 'У текущей игры нет таймера.',
	CURRENT_TIMER_INCORRECT_STATE: ({ timerState }) => {
		if (timerState === 'running') return 'Таймер уже запущен.'
		if (timerState === 'paused') return 'Таймер уже на паузе.'
		if (timerState === 'created') return 'Таймер ещё не запущен.'
		return 'Состояние таймера изменилось. Обнови данные игры.'
	},
	TIMER_PAUSE_DISABLED: 'В этой партии нельзя ставить таймер на паузу.',
	HISTORY_ENTRY_NOT_FOUND: 'Запись в истории не найдена.',

	NOT_ENOUGH_POINTS: ({ name, requiredPoints }, { points }) => {
		if (!name || requiredPoints == null) return 'Недостаточно очков для оплаты.'
		const type = points?.find((p) => p.name === name)
		if (!type || !points)
			return `Недостаточно очков «${name}». Для оплаты нужно ${requiredPoints}.`
		const cost = `${requiredPoints} ${pointUnit(type.id, requiredPoints, name, points)}`
		return `Недостаточно очков. Для оплаты нужно ${cost}.`
	},
	POINT_TYPE_ALREADY_EXISTS: ({ name }) =>
		`${named('Тип очков', name)} уже существует.`,
	POINT_TYPE_NOT_FOUND: ({ name }) => `${named('Тип очков', name)} не найден.`,
	SHARED_POINT_TYPE: ({ name }) =>
		`${named('Эти очки', name)} общие. Измени их у партии.`,
	NOT_SHARED_POINT_TYPE: ({ name }) =>
		`${named('Эти очки', name)} личные. Выбери участника.`,
	INCORRECT_POINT_TYPE_BOUNDS: (d) => {
		if (d.minimum != null && d.maximum != null && d.minimum > d.maximum)
			return `Минимум ${d.minimum} превышает максимум ${d.maximum}.`
		return d.value == null
			? 'Проверь границы и начальное значение очков.'
			: `Значение ${d.value} вне допустимого диапазона${bounds(d)}.`
	},
	INCORRECT_CHANGE_AMOUNT: (d) =>
		d.valueType === 'perk'
			? 'Укажи 1 для выдачи перка или −1 для снятия.'
			: `Укажи целое количество${bounds(d)}.`,
	CHANGE_ENTRY_TRANSFER_AMOUNT:
		'Для передачи нужен хотя бы один экземпляр предмета.',
	CHANGE_ENTRY_WITHOUT_TARGET: 'Проверь, какой ресурс выбран для изменения.',
	INVALID_CHOICE_GROUP: 'Проверь порядок вариантов и границы выбора в группах.',
	INVALID_PAYMENT:
		'Выбранные ресурсы не покрывают стоимость. Проверь состав оплаты.',
	MANUAL_GRANT_ENTRY_INVALID:
		'Проверь участника, ресурс и количество в ручном изменении.',
	EXCHANGE_ALREADY_EXISTS: ({ name }) =>
		`${named('Обмен', name)} уже существует.`,
	EXCHANGE_NOT_FOUND: 'Обмен больше недоступен.',
	EXCHANGE_USE_INVALID: 'Проверь выбранные ресурсы для обмена и оплаты.',
	CONDITION_ALREADY_EXISTS: ({ name }) =>
		`${named('Условие', name)} уже существует.`,
	CONDITION_INVALID: 'Проверь знак сравнения и порог очков в условии.',
	CONDITION_NOT_FOUND: 'Условие не найдено.',
	CONDITIONAL_GRANT_ALREADY_EXISTS:
		'Для этого перка уже настроена автоматическая выдача.',
	CONDITIONAL_GRANT_NOT_FOUND: 'Правило автоматической выдачи не найдено.',
	CONDITIONAL_GRANT_PERK_HAS_MODIFIERS:
		'Этот перк меняет очки, от которых зависит условие партии. Убери модификатор или выбери другой перк.',
	REWARD_NOT_FOUND: 'Правило награды не найдено.',
	REWARD_TRIGGER_ALREADY_EXISTS: duplicateRewardMessage,
	REWARD_TRIGGER_INVALID: 'Проверь событие и уточнение в правиле награды.',

	ITEM_ALREADY_EXISTS: ({ name }) =>
		`${named('Предмет', name)} уже существует.`,
	ITEM_NOT_FOUND: 'Предмет не найден в каталоге.',
	USER_ITEM_NOT_FOUND: 'У участника больше нет этого экземпляра предмета.',
	ITEM_CONDITIONS_INVALID: 'Проверь условия использования предмета.',
	ITEM_DISCARD_DISABLED: 'В этой партии нельзя удалять предметы.',
	ITEM_HOLDER_PLAYING:
		'Чтобы использовать предмет, владелец должен закончить текущую игру.',
	ITEM_REMOVAL_NOT_SUPPORTED:
		'Списывать предметы можно только при использовании предмета.',
	ITEM_TARGET_IS_HOLDER: 'Предмет нельзя применить к его владельцу.',
	ITEM_TARGET_NOT_OFFLINE:
		'Предмет можно применить только к участнику вне сети.',
	ITEM_TARGET_NOT_ONLINE: 'Предмет можно применить только к участнику в сети.',
	ITEM_USED_UP: 'У этого предмета закончились применения.',
	ITEM_USE_INVALID:
		'Проверь выбранные действия, участников и предметы для использования.',
	ITEMS_HELD_LIMIT: ({ limit }) =>
		limit == null
			? 'Превышен лимит предметов у участника.'
			: `Слишком много предметов. Лимит на участника составляет ${limit}.`,
	PERK_ALREADY_EXISTS: ({ name }) => `${named('Перк', name)} уже существует.`,
	PERK_ALREADY_OWNED: 'У участника уже есть этот перк.',
	PERK_NOT_FOUND: 'Перк не найден в каталоге.',
	PERK_NOT_OWNED: 'У участника нет этого перка.',
	PERK_HAS_NO_ABILITY: 'У этого перка нет способности.',
	PERK_HAS_NO_CHARGES: 'У способности этого перка нет счётчика зарядов.',
	PERK_USED_UP: 'У способности перка закончились применения.',
	PERK_ABILITY_INVALID:
		'Проверь настройки способности перка, число применений и заряды.',
	PERK_USE_INVALID: 'Проверь выбранные действия и цели способности перка.',
	PERK_CONDITION_PROTECTED:
		'Перк выдан по условию. Его нельзя снять вручную или потратить.',
	DUPLICATE_PERK_MODIFIER:
		'Для одного типа очков у перка может быть только один модификатор.',
	INCORRECT_PERK_MODIFIER_AMOUNT: modifier('перка'),
	EFFECT_ALREADY_EXISTS: ({ name }) =>
		`${named('Эффект', name)} уже существует.`,
	EFFECT_NOT_FOUND: 'Эффект не найден в каталоге.',
	EFFECT_NOT_OWNED: 'У участника недостаточно активных экземпляров эффекта.',
	USER_EFFECT_NOT_FOUND: 'У участника больше нет этого эффекта.',
	ACTION_CANCELLED: 'Эффект отменил действие.',
	EFFECT_END_BY_HAND_DISABLED:
		'В этой партии нельзя завершать эффекты вручную.',
	EFFECT_END_CHANGE_NOT_FOUND:
		'Для этого эффекта нет ожидающего изменения после завершения.',
	EFFECT_END_CHANGE_INVALID:
		'Проверь действия и цели изменения при завершении эффекта.',
	EFFECT_END_CONDITION_INVALID: 'Проверь условие завершения эффекта.',
	INCORRECT_EFFECT_DURATION: ({ minimumSeconds, maximumSeconds }) =>
		minimumSeconds != null && maximumSeconds != null
			? `Укажи длительность эффекта от ${minimumSeconds} до ${maximumSeconds} с.`
			: 'Проверь длительность эффекта.',
	DUPLICATE_EFFECT_MODIFIER:
		'Для одного типа очков у эффекта может быть только один модификатор.',
	INCORRECT_EFFECT_MODIFIER_AMOUNT: modifier('эффекта'),

	WHEEL_GROUP_ALREADY_EXISTS: ({ name }) =>
		`${named('Группа колеса', name)} уже существует.`,
	WHEEL_GROUP_NOT_FOUND: 'Группа колеса удалена или недоступна.',
	WHEEL_ROW_ALREADY_EXISTS: ({ name }) =>
		`${named('Пункт колеса', name)} уже существует. Проверь также удалённые пункты.`,
	WHEEL_ROW_NOT_FOUND: 'Пункт колеса больше недоступен.',
	WHEEL_ROW_INVALID: ({ gameGroup }) => {
		if (gameGroup === true) return 'Для группы игр укажи только название игры.'
		if (gameGroup === false)
			return 'Для пункта колеса укажи название, режим применения и изменения.'
		return 'Проверь настройки пункта колеса.'
	},
	WHEEL_ENTRIES_INVALID:
		'Проверь действия, участников и предметы для применения результата колеса.',
	WHEEL_GAME_ALREADY_IN_GROUP: 'Игра уже добавлена в эту группу колеса.',
	WHEEL_EFFECT_ROLL_ALREADY_APPLIED: 'Этот результат вращения уже применён.',
	LAST_WHEEL_EFFECTS_NOT_FOUND:
		'У этой группы нет сохранённого результата. Покрути колесо снова.',
	NOT_ENOUGH_AVAILABLE_WHEEL_EFFECTS:
		'В группе недостаточно доступных вариантов. Обратись к администратору партии.',
	WHEEL_TARGETS_INVALID:
		'Игра выпадает тому, кто крутит колесо. Убери других участников.',
	WHEEL_SPIN_COOLDOWN: ({ remainingSeconds }) =>
		remainingSeconds == null
			? 'До следующего вращения нужно подождать.'
			: `Колесо можно покрутить через ${formatSpanExact(remainingSeconds)}.`,
	WHEEL_SPIN_COST_INVALID:
		'Для цены вращения укажи отрицательное количество каждого ресурса и −1 для перка.',

	BAD_REQUEST: 'Сервер отклонил запрос. Проверь введённые данные.',
	UNEXPECTED: 'На сервере произошла ошибка. Попробуй позже.',
	SERVICE_UNAVAILABLE: 'Сервер временно недоступен. Попробуй позже.',
}

const statusMessages: Record<number, string> = {
	400: 'Проверь введённые данные.',
	401: 'Нет доступа к этому действию.',
	403: 'У тебя нет прав на это действие.',
	404: 'Запрошенные данные не найдены.',
	405: 'Сервер не поддерживает это действие.',
	408: 'Сервер не успел обработать запрос. Попробуй позже.',
	409: 'Данные изменились. Обнови их и повтори действие.',
	413: 'Размер отправленных данных превышает допустимый.',
	415: 'Сервер не поддерживает этот формат данных.',
	422: 'Проверь значения и повтори действие.',
	429: 'Слишком много запросов. Подожди немного.',
	504: 'Сервер не ответил вовремя. Попробуй позже.',
}

export const parseErrorBody = (raw: unknown): ErrorBody | undefined => {
	if (
		!raw ||
		typeof raw !== 'object' ||
		!('code' in raw) ||
		typeof raw.code !== 'string'
	)
		return
	const message =
		'message' in raw && typeof raw.message === 'string' ? raw.message : ''
	const details = 'details' in raw ? raw.details : null
	if (details && typeof details === 'object' && !Array.isArray(details)) {
		for (const [key, value] of Object.entries(details)) {
			if (['name', 'timerState', 'valueType'].includes(key)) {
				if (typeof value !== 'string') return { code: raw.code, message }
			} else if (key === 'gameGroup') {
				if (typeof value !== 'boolean') return { code: raw.code, message }
			} else if (!Number.isSafeInteger(value))
				return { code: raw.code, message }
		}
		return { code: raw.code, message, details }
	}
	return { code: raw.code, message }
}

export const errorBody = (error: unknown) =>
	(error as { body?: ErrorBody } | null)?.body

export const errorMessage = (error: unknown, labels: Labels = {}) => {
	const body = errorBody(error)
	const code = body?.code
	if (typeof code === 'string' && Object.hasOwn(messages, code)) {
		const message = messages[code]
		return typeof message === 'string'
			? message
			: message(body?.details ?? {}, labels)
	}
	const status = (error as { status?: number } | null)?.status
	if (typeof status === 'number') {
		return (
			statusMessages[status] ??
			(status >= 500
				? 'Сервер недоступен. Попробуй позже.'
				: 'Не удалось выполнить запрос. Попробуй ещё раз.')
		)
	}
	return 'Не удалось выполнить действие. Проверь соединение и попробуй ещё раз.'
}
