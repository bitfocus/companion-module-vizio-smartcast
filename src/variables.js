const NAMES = {
	information: 'Information',
	power: 'Power State',
	current_input: 'Current Input',
	volume: 'Volume',
	muted: 'Mute State',
	cast_name: 'Cast Name',
	serial_number: 'Serial Number',
	model_name: 'Model Name',
	version: 'Version',
	cast_version: 'Cast Version',
	scpl_version: 'SCPL Version',
	resolution: 'Resolution',
}

export default {
	initVariables() {
		this.setVariableDefinitions(Object.fromEntries(Object.entries(NAMES).map(([id, name]) => [id, { name }])))
	},

	checkVariables() {
		this.setVariableValues({
			...this.STATUS,
			power: this.STATUS.power === 1 ? 'On' : 'Off',
			muted: this.STATUS.muted ? 'On' : 'Off',
		})
	},
}
