import { InstanceStatus } from '@companion-module/base'
import { SmartCast, isNetworkError, wakeOnLan } from './smartcast.js'

const DEVICE_NAME = 'Bitfocus Companion'
const WAKE_TIMEOUT = 30000
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export default {
	initConnection() {
		this.stopPolling()
		this.pairingSession = null
		this.inputsLoaded = false

		if (!this.config.host) {
			this.tv = null
			this.updateStatus(InstanceStatus.BadConfig, 'Enter the IP address of the TV')
			return
		}

		this.tv = new SmartCast({
			host: this.config.host,
			port: this.config.port === 'auto' ? null : this.config.port,
			authToken: this.secrets.authToken,
		})

		if (!this.secrets.authToken) {
			this.updateStatus(InstanceStatus.BadConfig, 'Not paired. Use the "Pairing: Start" action')
			return
		}

		this.updateStatus(InstanceStatus.Connecting)
		this.poll(this.generation)
	},

	stopPolling() {
		// Bumping the generation makes any poll that is still in flight discard its result
		this.generation = (this.generation ?? 0) + 1
		clearTimeout(this.pollTimer)
		this.pollTimer = null
	},

	async poll(generation) {
		await this.refreshState(generation)
		if (generation !== this.generation) return

		// Errors never stop polling, so the connection recovers by itself when the TV comes back
		if (this.config.polling) {
			const rate = Math.max(1000, Number(this.config.pollingrate) || 2000)
			this.pollTimer = setTimeout(() => this.poll(generation), rate)
		}
	},

	async refreshState(generation = this.generation) {
		const tv = this.tv
		if (!tv) return
		const stale = () => generation !== this.generation

		try {
			const power = await tv.getPower()
			if (stale()) return
			this.STATUS.power = power
			this.setConnected()

			if (power === 1) {
				if (!this.inputsLoaded) await this.loadInputs(tv, stale)
				await this.optional('current input', stale, async () => {
					const input = await tv.getCurrentInput()
					if (!stale()) this.STATUS.current_input = String(input?.value ?? '')
				})
				await this.optional('audio settings', stale, async () => {
					const { volume, mute } = await tv.getAudio()
					if (stale()) return
					if (volume) this.STATUS.volume = Number(volume.value)
					if (mute) this.STATUS.muted = String(mute.value).toLowerCase() === 'on'
				})
			} else {
				this.STATUS.muted = false
			}
		} catch (error) {
			if (stale()) return
			this.handleError(error)
		}

		if (stale()) return
		this.checkVariables()
		this.checkAllFeedbacks()
	},

	// A setting that one model does not support must not take the whole connection down
	async optional(name, stale, fn) {
		try {
			await fn()
		} catch (error) {
			if (!stale() && this.config.verbose) this.log('debug', `Could not read ${name}: ${error.message}`)
		}
	},

	async loadInputs(tv, stale) {
		await this.optional('input list', stale, async () => {
			const inputs = await tv.getInputs()
			if (stale()) return
			this.INPUTS = inputs.map((i) => ({
				id: i.name,
				label: i.customName && i.customName !== i.name ? `${i.name} (${i.customName})` : i.name,
			}))
			this.inputsLoaded = true
			this.initActions()
			this.initFeedbacks()
		})

		await this.optional('device information', stale, async () => {
			const info = await tv.getDeviceInfo()
			if (stale()) return
			this.STATUS.cast_name = info.cast_name ?? info.name ?? ''
			this.STATUS.model_name = info.model_name ?? info.system_info?.model_name ?? ''
			this.STATUS.serial_number = info.system_info?.serial_number ?? info.serial_number ?? ''
			this.STATUS.version = info.system_info?.version ?? info.version ?? ''
			this.STATUS.cast_version = info.cast_version ?? ''
			this.STATUS.scpl_version = info.scpl_version ?? ''
			this.STATUS.resolution = info.resolution ?? ''
		})
	},

	setConnected() {
		this.lastError = ''
		this.STATUS.information = 'Connected to TV.'
		this.updateStatus(InstanceStatus.Ok)
	},

	handleError(error) {
		let message = error?.message || String(error)
		let status = InstanceStatus.ConnectionFailure

		if (error?.code === 'AUTH' || /REQUIRES_PAIRING|PAIRING_DENIED|INVALID_AUTH/.test(error?.code ?? '')) {
			status = InstanceStatus.AuthenticationFailure
			message = `Authorization failed, pair the TV again: ${message}`
		} else if (isNetworkError(error)) {
			message = `Cannot reach the TV (${error.code}). Check the IP address, port and that the TV is awake`
			this.STATUS.power = 0
			this.STATUS.muted = false
		}

		this.STATUS.information = 'Error - See Log'
		this.updateStatus(status, message)
		// Only log changes so that polling an offline TV does not flood the log
		if (message !== this.lastError) this.log('error', message)
		this.lastError = message
	},

	// Run a command from an action, then refresh so feedbacks react immediately
	async runCommand(fn) {
		if (!this.tv) return this.log('warn', 'No TV is configured')
		if (!this.secrets.authToken) return this.log('warn', 'The TV is not paired yet')
		try {
			await fn(this.tv)
		} catch (error) {
			return this.handleError(error)
		}
		this.setConnected()
		if (!this.config.polling) {
			await sleep(500)
			await this.refreshState()
		}
	},

	async powerOn() {
		if (this.config.mac) {
			try {
				await wakeOnLan(this.config.mac, this.config.host)
			} catch (error) {
				this.log('warn', `Wake-on-LAN failed: ${error.message}`)
			}
		}
		await this.runCommand(async (tv) => {
			// A waking TV needs several seconds before its API answers, so keep trying for a while
			const deadline = Date.now() + (this.config.mac ? WAKE_TIMEOUT : 0)
			for (;;) {
				try {
					return await tv.sendKey('POW_ON')
				} catch (error) {
					const settingsChanged = this.tv !== tv
					if (!isNetworkError(error) || settingsChanged || Date.now() >= deadline) throw error
					await sleep(2000)
				}
			}
		})
	},

	deviceId() {
		return `companion-${this.id}`
	},

	async startPairing() {
		if (!this.tv) return this.log('warn', 'Enter the IP address of the TV first')
		// Use a separate client without a token, so polling with the existing token is not disturbed
		const client = new SmartCast({ host: this.tv.host, port: this.tv.port })
		try {
			this.pairingSession = await client.startPairing(this.deviceId(), DEVICE_NAME)
			this.pairingClient = client
			this.log('info', 'Pairing started. Run "Pairing: Enter PIN" with the code shown on the TV')
		} catch (error) {
			const hint = error.code === 'BLOCKED' ? ' Run "Pairing: Cancel", then try again' : ''
			this.log('error', `Could not start pairing: ${error.message}.${hint}`)
		}
	},

	async finishPairing(pin) {
		if (!this.pairingSession) return this.log('error', 'Run "Pairing: Start" first')
		try {
			const authToken = await this.pairingClient.finishPairing(this.pairingSession, String(pin).trim())
			this.secrets = { ...this.secrets, authToken }
			this.saveConfig(this.config, this.secrets)
			this.log('info', 'Pairing successful')
			this.initConnection()
		} catch (error) {
			this.log('error', `Pairing failed: ${error.message}`)
		}
	},

	async cancelPairing() {
		if (!this.tv) return
		try {
			await this.tv.cancelPairing(this.deviceId(), DEVICE_NAME)
			this.pairingSession = null
			this.log('info', 'Pairing cancelled')
		} catch (error) {
			this.log('error', `Could not cancel pairing: ${error.message}`)
		}
	},
}
