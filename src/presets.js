import { combineRgb } from '@companion-module/base'

const WHITE = combineRgb(255, 255, 255)
const BLACK = combineRgb(0, 0, 0)
const RED = combineRgb(255, 0, 0)

export default {
	initPresets() {
		const button = (name, text, actionId, options, feedbacks = []) => ({
			type: 'simple',
			name,
			style: { text, size: 'auto', color: WHITE, bgcolor: BLACK },
			steps: [{ down: [{ actionId, options }], up: [] }],
			feedbacks,
		})

		const presets = {
			power_toggle: button(
				'Power Toggle',
				`Power: $(${this.label}:power)`,
				'power',
				{ power: 'power_toggle' },
				[{ feedbackId: 'powerState', options: { state: 1 }, style: { color: WHITE, bgcolor: RED } }],
			),
			mute_toggle: button('Mute Toggle', 'Mute', 'mute', { mute: 'mute_toggle' }, [
				{ feedbackId: 'muteState', options: {}, style: { color: WHITE, bgcolor: RED } },
			]),
			volume_up: button('Volume Up', 'Vol +', 'volume_step', { direction: 'VOL_UP', steps: 1 }),
			volume_down: button('Volume Down', 'Vol -', 'volume_step', { direction: 'VOL_DOWN', steps: 1 }),
		}

		this.setPresetDefinitions(
			[
				{ id: 'power', name: 'Power', definitions: ['power_toggle'] },
				{ id: 'audio', name: 'Audio', definitions: ['mute_toggle', 'volume_up', 'volume_down'] },
			],
			presets,
		)
	},
}
