import { checkForUpdates } from './services/autoUpdate'
import './style.css'

async function start() {
	const status = document.createElement('div')
	status.className = 'startup-status'
	status.role = 'status'
	status.textContent = 'Проверка обновлений…'
	document.querySelector('#app')?.append(status)

	try {
		const restarting = await checkForUpdates(() => {
			status.textContent = 'Установка обновления…'
		})
		if (restarting) return
	} catch (error) {
		console.error(error)
	}

	// Loading the router and stores can start requests to the game server.
	await import('./bootstrap')
}

void start()
