import type { Api } from '../contracts'
import { adminCatalog } from './adminCatalog'
import { parameters } from './parameters'
import { adminRewards } from './adminRewards'
import { adminWheel } from './adminWheel'
import { auth } from './auth'
import { conditions } from './conditions'
import { conditionalGrants } from './conditionalGrants'
import { adminExchanges, exchanges } from './exchanges'
import { feedback } from './feedback'
import { completed, currentGame, wishlist } from './games'
import { journal } from './journal'
import { manual } from './manual'
import { members } from './members'
import { adminMembers, parties, session } from './parties'
import { presence } from './presence'
import { resources } from './resources'
import { timer } from './timers'
import { wheel } from './wheel'

export const httpApi: Api = {
	feedback,
	auth,
	session,
	currentGame,
	timer,
	wheel,
	wishlist,
	completed,
	resources,
	journal,
	members,
	exchanges,
	manual,
	presence,
	parties,
	parameters,
	conditions,
	conditionalGrants,
	admin: {
		catalog: adminCatalog,
		exchanges: adminExchanges,
		rewards: adminRewards,
		wheel: adminWheel,
		members: adminMembers,
	},
}
