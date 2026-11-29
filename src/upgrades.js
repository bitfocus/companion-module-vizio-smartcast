export default [
	// Existing placeholder. Upgrade scripts are tracked by position, so it must stay first.
	() => ({ updatedConfig: null, updatedActions: [], updatedFeedbacks: [] }),

	// v3: "firmware" became "port", and the auth token moved to secrets
	(_context, props) => {
		const result = { updatedConfig: null, updatedSecrets: null, updatedActions: [], updatedFeedbacks: [] }
		if (!props.config) return result

		const { firmware, authToken, ...config } = props.config
		if (firmware === undefined && authToken === undefined) return result

		config.port = config.port ?? (firmware === '2' ? '9000' : 'auto')
		config.pollingrate = Number(config.pollingrate) || 2000
		result.updatedConfig = config
		if (authToken) result.updatedSecrets = { ...(props.secrets ?? {}), authToken }
		return result
	},
]
