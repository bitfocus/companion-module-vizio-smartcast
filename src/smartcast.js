// Minimal client for the Vizio SmartCast HTTPS API (TVs). No third-party dependencies.
import https from 'node:https'
import dgram from 'node:dgram'

export const PORTS = [7345, 9000] // firmware 4.0+ uses 7345, older uses 9000

const SETTINGS = '/menu_native/dynamic/tv_settings'

// [codeset, code]
export const KEYS = {
	UP: [3, 8], DOWN: [3, 0], LEFT: [3, 1], RIGHT: [3, 7], OK: [3, 2],
	BACK: [4, 0], SMARTCAST: [4, 3], CC_TOGGLE: [4, 4], INFO: [4, 6], MENU: [4, 8], HOME: [4, 15], EXIT: [9, 0],
	PLAY: [2, 3], PAUSE: [2, 2], SEEK_FWD: [2, 0], SEEK_BACK: [2, 1],
	VOL_UP: [5, 1], VOL_DOWN: [5, 0], MUTE_OFF: [5, 2], MUTE_ON: [5, 3], MUTE_TOGGLE: [5, 4],
	PIC_MODE: [6, 0], PIC_SIZE: [6, 2], INPUT_NEXT: [7, 1],
	CH_UP: [8, 1], CH_DOWN: [8, 0], CH_PREV: [8, 2],
	POW_OFF: [11, 0], POW_ON: [11, 1], POW_TOGGLE: [11, 2],
}

// Firmware versions differ in the capitalisation of response keys, so normalise them all to lower case.
export function lowerKeys(value) {
	if (Array.isArray(value)) return value.map(lowerKeys)
	if (value && typeof value === 'object') {
		return Object.fromEntries(Object.entries(value).map(([k, v]) => [k.toLowerCase(), lowerKeys(v)]))
	}
	return value
}

export class SmartCastError extends Error {
	constructor(message, code) {
		super(message)
		this.name = 'SmartCastError'
		this.code = code
	}
}

export class SmartCast {
	constructor({ host, port, authToken, timeout = 5000 }) {
		this.host = host
		this.port = port ? Number(port) : null
		this.authToken = authToken || ''
		this.timeout = timeout
	}

	_send(port, method, path, body) {
		return new Promise((resolve, reject) => {
			const payload = body ? JSON.stringify(body) : null
			const headers = {}
			if (payload) {
				headers['Content-Type'] = 'application/json'
				headers['Content-Length'] = Buffer.byteLength(payload)
			}
			if (this.authToken) headers.AUTH = this.authToken

			const req = https.request(
				// The TV presents a self-signed certificate, so it cannot be verified.
				{ host: this.host, port, method, path, headers, rejectUnauthorized: false, agent: false },
				(res) => {
					let text = ''
					res.setEncoding('utf8')
					res.on('data', (chunk) => (text += chunk))
					res.on('error', reject)
					res.on('end', () => {
						if (res.statusCode !== 200) {
							const code = res.statusCode === 401 || res.statusCode === 403 ? 'AUTH' : 'HTTP'
							return reject(new SmartCastError(`TV returned HTTP ${res.statusCode}`, code))
						}
						let data
						try {
							data = lowerKeys(JSON.parse(text))
						} catch {
							return reject(new SmartCastError('TV returned an unreadable response', 'PARSE'))
						}
						const result = String(data?.status?.result ?? '').toUpperCase()
						if (result !== 'SUCCESS') {
							const detail = data?.status?.detail ? ` (${data.status.detail})` : ''
							return reject(new SmartCastError(`${result || 'UNKNOWN'}${detail}`, result))
						}
						resolve(data)
					})
				},
			)
			const timer = setTimeout(() => {
				req.destroy(new SmartCastError('Connection timed out', 'ETIMEDOUT'))
			}, this.timeout)
			req.on('close', () => clearTimeout(timer))
			req.on('error', reject)
			req.end(payload)
		})
	}

	// With no fixed port, find the one that answers using a harmless read, so commands are never sent twice.
	async _resolvePort() {
		if (this.port) return this.port
		let lastError
		for (const port of PORTS) {
			try {
				await this._send(port, 'GET', '/state/device/deviceinfo')
				this.port = port
				return port
			} catch (error) {
				// An API-level reply still proves this is the right port
				if (!isNetworkError(error)) {
					this.port = port
					return port
				}
				lastError = error
			}
		}
		throw lastError
	}

	async request(method, path, body) {
		return this._send(await this._resolvePort(), method, path, body)
	}

	// ---- Pairing ----
	async startPairing(deviceId, deviceName) {
		const data = await this.request('PUT', '/pairing/start', { DEVICE_ID: deviceId, DEVICE_NAME: deviceName })
		return { deviceId, token: data.item.pairing_req_token, challengeType: data.item.challenge_type }
	}

	async finishPairing(session, pin) {
		const data = await this.request('PUT', '/pairing/pair', {
			DEVICE_ID: session.deviceId,
			CHALLENGE_TYPE: Number(session.challengeType),
			PAIRING_REQ_TOKEN: Number(session.token),
			RESPONSE_VALUE: String(pin),
		})
		this.authToken = data.item.auth_token
		return this.authToken
	}

	async cancelPairing(deviceId, deviceName) {
		await this.request('PUT', '/pairing/cancel', { DEVICE_ID: deviceId, DEVICE_NAME: deviceName })
	}

	// ---- Remote keys ----
	async sendKey(name, count = 1) {
		const key = KEYS[name]
		if (!key) throw new SmartCastError(`Unknown key ${name}`, 'BAD_KEY')
		const press = { CODESET: key[0], CODE: key[1], ACTION: 'KEYPRESS' }
		await this.request('PUT', '/key_command/', { KEYLIST: Array.from({ length: count }, () => press) })
	}

	// ---- State ----
	async getPower() {
		const data = await this.request('GET', '/state/device/power_mode')
		return Number(data.items?.[0]?.value) === 1 ? 1 : 0
	}

	async getCurrentInput() {
		const data = await this.request('GET', `${SETTINGS}/devices/current_input`)
		return data.items?.[0]
	}

	async getInputs() {
		const data = await this.request('GET', `${SETTINGS}/devices/name_input`)
		return (data.items ?? [])
			.filter((item) => item.cname !== 'current_input')
			.map((item) => ({ name: item.name, customName: item.value?.name ?? item.value ?? '' }))
	}

	async setInput(name) {
		// A fresh HASHVAL is required for every change
		const current = await this.getCurrentInput()
		if (!current) throw new SmartCastError('Could not read the current input', 'NO_INPUT')
		await this.request('PUT', `${SETTINGS}/devices/current_input`, {
			REQUEST: 'MODIFY',
			VALUE: name,
			HASHVAL: Number(current.hashval),
		})
	}

	async getAudio() {
		const data = await this.request('GET', `${SETTINGS}/audio`)
		const find = (cname) => (data.items ?? []).find((item) => item.cname === cname)
		return { volume: find('volume'), mute: find('mute') }
	}

	async setVolume(level) {
		const { volume } = await this.getAudio()
		if (!volume) throw new SmartCastError('The TV did not report a volume setting', 'NO_VOLUME')
		await this.request('PUT', `${SETTINGS}/audio/volume`, {
			REQUEST: 'MODIFY',
			VALUE: Math.round(level),
			HASHVAL: Number(volume.hashval),
		})
	}

	async launchApp({ appId, nameSpace, message }) {
		await this.request('PUT', '/app/launch', {
			VALUE: { APP_ID: String(appId), NAME_SPACE: Number(nameSpace), MESSAGE: message || null },
		})
	}

	async getDeviceInfo() {
		const data = await this.request('GET', '/state/device/deviceinfo')
		return data.items?.[0]?.value ?? {}
	}
}

export function isNetworkError(error) {
	// Socket level failures (ECONNREFUSED, ETIMEDOUT, EPROTO ...) as opposed to replies from the API
	return /^(E[A-Z]+|ERR_[A-Z0-9_]+)$/.test(String(error?.code ?? ''))
}

export function magicPacket(mac) {
	const hex = String(mac).replace(/[^0-9a-f]/gi, '')
	if (hex.length !== 12) throw new SmartCastError('MAC address must be 12 hex digits', 'BAD_MAC')
	return Buffer.concat([Buffer.alloc(6, 0xff), ...Array(16).fill(Buffer.from(hex, 'hex'))])
}

export function wakeOnLan(mac, host) {
	const packet = magicPacket(mac)
	// Send to the local broadcast address and to the /24 broadcast of the TV
	const targets = ['255.255.255.255']
	if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) targets.push(host.replace(/\d+$/, '255'))
	return new Promise((resolve, reject) => {
		const socket = dgram.createSocket('udp4')
		socket.once('error', (error) => {
			socket.close()
			reject(error)
		})
		socket.bind(() => {
			socket.setBroadcast(true)
			let remaining = targets.length
			for (const target of targets) {
				socket.send(packet, 9, target, () => {
					if (--remaining === 0) {
						socket.close()
						resolve()
					}
				})
			}
		})
	})
}
