const APPS = {
	home: { label: 'SmartCast Home', appId: '1', nameSpace: 4, message: 'http://127.0.0.1:12345/scfs/sctv/main.html' },
	netflix: { label: 'Netflix', appId: '1', nameSpace: 3 },
	youtube: { label: 'YouTube', appId: '1', nameSpace: 5 },
	youtubetv: { label: 'YouTube TV', appId: '3', nameSpace: 5 },
	prime: { label: 'Prime Video', appId: '4', nameSpace: 2 },
	hulu: { label: 'Hulu', appId: '3', nameSpace: 2 },
	disney: { label: 'Disney+', appId: '75', nameSpace: 2 },
	plex: { label: 'Plex', appId: '9', nameSpace: 2 },
}

const REMOTE_KEYS = [
	['UP', 'Up'], ['DOWN', 'Down'], ['LEFT', 'Left'], ['RIGHT', 'Right'], ['OK', 'OK'],
	['BACK', 'Back'], ['EXIT', 'Exit'], ['HOME', 'Home'], ['SMARTCAST', 'SmartCast'], ['MENU', 'Menu'], ['INFO', 'Info'],
	['PLAY', 'Play'], ['PAUSE', 'Pause'], ['SEEK_FWD', 'Seek Forward'], ['SEEK_BACK', 'Seek Back'],
	['CH_UP', 'Channel Up'], ['CH_DOWN', 'Channel Down'], ['CH_PREV', 'Previous Channel'],
	['INPUT_NEXT', 'Next Input'], ['CC_TOGGLE', 'Closed Captions'], ['PIC_MODE', 'Picture Mode'], ['PIC_SIZE', 'Picture Size'],
].map(([id, label]) => ({ id, label }))

export default {
	initActions() {
		this.setActionDefinitions({
			pair: {
				name: 'Pairing: Start',
				options: [],
				callback: async () => this.startPairing(),
			},
			pin: {
				name: 'Pairing: Enter PIN',
				options: [{ type: 'textinput', id: 'pin', label: 'PIN code shown on the TV', default: '' }],
				callback: async (action) => this.finishPairing(action.options.pin),
			},
			pair_cancel: {
				name: 'Pairing: Cancel',
				options: [],
				callback: async () => this.cancelPairing(),
			},
			power: {
				name: 'Power State',
				options: [
					{
						type: 'dropdown',
						id: 'power',
						label: 'On/Off',
						default: 'power_on',
						choices: [
							{ id: 'power_on', label: 'On' },
							{ id: 'power_off', label: 'Off' },
							{ id: 'power_toggle', label: 'Toggle' },
						],
					},
				],
				callback: async ({ options }) => {
					if (options.power === 'power_on') return this.powerOn()
					if (options.power === 'power_off') return this.runCommand((tv) => tv.sendKey('POW_OFF'))
					// A sleeping TV may not answer, so toggle uses the last known state to decide when to wake it
					if (this.STATUS.power !== 1 && this.config.mac) return this.powerOn()
					return this.runCommand((tv) => tv.sendKey('POW_TOGGLE'))
				},
			},
			input: {
				name: 'Active Input',
				options: [
					{
						type: 'dropdown',
						id: 'input',
						label: 'Input to make active',
						default: this.INPUTS[0]?.id ?? 'HDMI-1',
						choices: this.INPUTS.length ? this.INPUTS : [{ id: 'HDMI-1', label: 'HDMI-1' }],
						allowCustom: true,
						allowInvalidValues: true,
					},
				],
				callback: async ({ options }) => this.runCommand((tv) => tv.setInput(String(options.input))),
			},
			input_manual: {
				name: 'Active Input - Manual',
				options: [
					{ type: 'textinput', id: 'input-manual', label: 'Name of the input', default: '', useVariables: true },
				],
				callback: async ({ options }) => {
					const wanted = String(options['input-manual'] ?? '').trim()
					if (!wanted) return
					// Accept either the input name or the custom label shown on the TV
					const lower = wanted.toLowerCase()
					const match = this.INPUTS.find(
						(i) => i.id.toLowerCase() === lower || i.label.toLowerCase().endsWith(`(${lower})`),
					)
					return this.runCommand((tv) => tv.setInput(match?.id ?? wanted))
				},
			},
			mute: {
				name: 'Set Mute State',
				options: [
					{
						type: 'dropdown',
						id: 'mute',
						label: 'On/Off',
						default: 'mute_off',
						choices: [
							{ id: 'mute_on', label: 'Mute On' },
							{ id: 'mute_off', label: 'Mute Off' },
							{ id: 'mute_toggle', label: 'Mute Toggle' },
						],
					},
				],
				callback: async ({ options }) => {
					const key = { mute_on: 'MUTE_ON', mute_off: 'MUTE_OFF', mute_toggle: 'MUTE_TOGGLE' }[options.mute]
					if (key) return this.runCommand((tv) => tv.sendKey(key))
				},
			},
			volume: {
				name: 'Set Volume Level',
				options: [
					{
						type: 'number',
						id: 'volume',
						label: 'Volume level (0-100)',
						min: 0,
						max: 100,
						default: 20,
						clampValues: true,
					},
				],
				callback: async ({ options }) => this.runCommand((tv) => tv.setVolume(Number(options.volume))),
			},
			volume_step: {
				name: 'Volume Up/Down',
				options: [
					{
						type: 'dropdown',
						id: 'direction',
						label: 'Direction',
						default: 'VOL_UP',
						choices: [
							{ id: 'VOL_UP', label: 'Up' },
							{ id: 'VOL_DOWN', label: 'Down' },
						],
					},
					{ type: 'number', id: 'steps', label: 'Steps', min: 1, max: 20, default: 1, asInteger: true, clampValues: true },
				],
				callback: async ({ options }) =>
					this.runCommand((tv) => tv.sendKey(options.direction, Number(options.steps) || 1)),
			},
			remote_key: {
				name: 'Remote Key',
				options: [{ type: 'dropdown', id: 'key', label: 'Key', default: 'OK', choices: REMOTE_KEYS }],
				callback: async ({ options }) => this.runCommand((tv) => tv.sendKey(options.key)),
			},
			launch_app: {
				name: 'Launch App',
				options: [
					{
						type: 'dropdown',
						id: 'app',
						label: 'App',
						default: 'home',
						choices: Object.entries(APPS).map(([id, app]) => ({ id, label: app.label })),
					},
				],
				callback: async ({ options }) => {
					const app = APPS[options.app]
					if (app) return this.runCommand((tv) => tv.launchApp(app))
				},
			},
		})
	},
}
