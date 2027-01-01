/**
 * A refused dependency change must reach the caller as an error.
 * process.exit() here would also stop the MCP server that runs these functions.
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { jest } from '@jest/globals';

import {
	addDependency,
	fixDependenciesCommand,
	removeDependency,
	validateDependenciesCommand
} from '../../../../../scripts/modules/dependency-manager.js';

describe('dependency errors', () => {
	let projectRoot;
	let tasksPath;
	let exitSpy;

	const task = (id, dependencies) => ({
		id,
		title: `Task ${id}`,
		status: 'pending',
		dependencies,
		subtasks: []
	});

	beforeEach(() => {
		projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-dependency-'));
		tasksPath = path.join(projectRoot, 'tasks.json');
		fs.writeFileSync(
			tasksPath,
			JSON.stringify({ master: { tasks: [task(1, []), task(2, [1])] } })
		);
		jest.spyOn(console, 'log').mockImplementation(() => {});
		exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {
			throw new Error('process.exit was called');
		});
	});

	afterEach(() => {
		jest.restoreAllMocks();
		fs.rmSync(projectRoot, { recursive: true, force: true });
	});

	const context = () => ({ projectRoot, tag: 'master' });

	it.each([
		['a circular dependency', 1, 2, 'circular dependency'],
		['a missing dependency', 2, 99, '99 does not exist'],
		['a missing task', 99, 1, 'Task 99 not found'],
		['a dependency on itself', 2, 2, 'cannot depend on itself'],
		['a missing subtask', '1.5', 2, 'Subtask 1.5 not found']
	])('addDependency throws on %s', async (_, id, dependsOn, message) => {
		const before = fs.readFileSync(tasksPath, 'utf8');

		await expect(
			addDependency(tasksPath, id, dependsOn, context())
		).rejects.toThrow(message);

		expect(exitSpy).not.toHaveBeenCalled();
		expect(fs.readFileSync(tasksPath, 'utf8')).toBe(before);
	});

	it('removeDependency throws on a missing task', async () => {
		await expect(removeDependency(tasksPath, 99, 1, context())).rejects.toThrow(
			'Task 99 not found'
		);

		expect(exitSpy).not.toHaveBeenCalled();
	});

	it.each([
		['validateDependenciesCommand', validateDependenciesCommand],
		['fixDependenciesCommand', fixDependenciesCommand]
	])('%s throws on an unreadable tasks file', async (_, command) => {
		fs.writeFileSync(tasksPath, '{ broken');

		await expect(command(tasksPath, { context: context() })).rejects.toThrow(
			'No valid tasks found'
		);

		expect(exitSpy).not.toHaveBeenCalled();
	});
});
