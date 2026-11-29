import { Regex } from '@companion-module/base'

export default {
	getConfigFields() {
		return [
			{
				type: 'static-text',
				id: 'info',
				width: 12,
				label: 'Setup',
				value:
					'Controls VIZIO SmartCast TVs. Save the IP address, press a button with "Pairing: Start", then enter the code shown on the TV using "Pairing: Enter PIN". See the module help for details.',
			},
			{ type: 'textinput', id: 'host', label: 'TV IP Address', width: 6, regex: Regex.IP },
			{
				type: 'dropdown',
				id: 'port',
				label: 'API Port',
				width: 6,
				default: 'auto',
				choices: [
					{ id: 'auto', label: 'Automatic' },
					{ id: '7345', label: '7345 (firmware 4.0 and newer)' },
					{ id: '9000', label: '9000 (older firmware)' },
				],
			},
			{ type: 'textinput', id: 'mac', label: 'MAC Address (optional, for Wake-on-LAN)', width: 6, default: '' },
			{ type: 'secret-text', id: 'authToken', label: 'Authorization Token (filled in by pairing)', width: 6 },
			{
				type: 'checkbox',
				id: 'polling',
				label: 'Enable Polling (keeps feedbacks and variables current)',
				width: 6,
				default: true,
				disableAutoExpression: true,
			},
			{
				type: 'number',
				id: 'pollingrate',
				label: 'Polling Rate (ms)',
				width: 6,
				default: 2000,
				min: 1000,
				max: 60000,
				isVisibleExpression: '$(options:polling) == true',
			},
			{ type: 'checkbox', id: 'verbose', label: 'Enable Verbose Logging', width: 6, default: false },
		]
	},
}
