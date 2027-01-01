/**
 * The MCP server talks JSON-RPC over stdout, so telemetry messages must not
 * be written there.
 */

import { jest } from '@jest/globals';

jest.unstable_mockModule('@sentry/node', () => ({
	init: jest.fn(),
	flush: jest.fn()
}));

jest.unstable_mockModule('../../../scripts/modules/config-manager.js', () => ({
	getAnonymousTelemetryEnabled: jest.fn(() => false),
	setSuppressConfigWarnings: jest.fn()
}));

const { initializeSentry } = await import('../../../src/telemetry/sentry.js');

describe('telemetry messages', () => {
	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('should not write to stdout when telemetry is disabled', () => {
		const stdout = jest.spyOn(console, 'log').mockImplementation(() => {});
		const stderr = jest.spyOn(console, 'error').mockImplementation(() => {});

		initializeSentry();

		expect(stdout).not.toHaveBeenCalled();
		expect(stderr).toHaveBeenCalledWith(
			expect.stringContaining('Anonymous telemetry disabled')
		);
	});
});
