import { InstanceBase } from '@companion-module/base'

import UpgradeScripts from './upgrades.js'
import config from './config.js'
import connection from './connection.js'
import actions from './actions.js'
import variables from './variables.js'
import feedbacks from './feedbacks.js'
import presets from './presets.js'

export { UpgradeScripts }

export default class VizioInstance extends InstanceBase {
	constructor(internal) {
		super(internal)

		Object.assign(this, config, connection, actions, variables, feedbacks, presets)

		this.tv = null
		this.secrets = {}
		this.INPUTS = []
		this.STATUS = {
			information: '',
			power: 0,
			current_input: '',
			volume: '',
			muted: false,
			cast_name: '',
			serial_number: '',
			model_name: '',
			version: '',
			cast_version: '',
			scpl_version: '',
			resolution: '',
		}
	}

	async init(config, _isFirstInit, secrets) {
		await this.configUpdated(config, secrets)
	}

	async configUpdated(config, secrets) {
		this.config = config
		this.secrets = secrets ?? {}
		this.INPUTS = []

		this.initActions()
		this.initFeedbacks()
		this.initVariables()
		this.initPresets()
		this.checkVariables()
		this.checkAllFeedbacks()

		this.initConnection()
	}

	async destroy() {
		this.stopPolling()
		this.tv = null
	}
}
