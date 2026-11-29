import { combineRgb } from '@companion-module/base'

const WHITE = combineRgb(255, 255, 255)
const RED = combineRgb(255, 0, 0)
const GREEN = combineRgb(0, 255, 0)

export default {
	initFeedbacks() {
		this.setFeedbackDefinitions({
			powerState: {
				type: 'boolean',
				name: 'Show Power State On Button',
				description: 'Indicate whether the TV is on or off',
				defaultStyle: { color: WHITE, bgcolor: RED },
				options: [
					{
						type: 'dropdown',
						id: 'state',
						label: 'Indicate when',
						default: 1,
						choices: [
							{ id: 1, label: 'On' },
							{ id: 0, label: 'Off' },
						],
					},
				],
				callback: ({ options }) => this.STATUS.power === Number(options.state),
			},
			inputState: {
				type: 'boolean',
				name: 'Show Selected Input on Button',
				description: 'Indicate if an input is currently selected',
				defaultStyle: { color: WHITE, bgcolor: GREEN },
				options: [
					{
						type: 'dropdown',
						id: 'input',
						label: 'Input',
						default: this.INPUTS[0]?.id ?? 'HDMI-1',
						choices: this.INPUTS.length ? this.INPUTS : [{ id: 'HDMI-1', label: 'HDMI-1' }],
						allowCustom: true,
						allowInvalidValues: true,
					},
				],
				callback: ({ options }) => {
					const current = String(this.STATUS.current_input).toLowerCase()
					const wanted = String(options.input).toLowerCase()
					if (current === wanted) return true
					// Some firmware reports the custom label as the current input
					const input = this.INPUTS.find((i) => i.id.toLowerCase() === wanted)
					return !!input && input.label.toLowerCase().endsWith(`(${current})`)
				},
			},
			muteState: {
				type: 'boolean',
				name: 'Show Mute State on Button',
				description: 'Indicate if the TV is muted',
				defaultStyle: { color: WHITE, bgcolor: RED },
				options: [],
				callback: () => this.STATUS.muted,
			},
		})
	},
}
