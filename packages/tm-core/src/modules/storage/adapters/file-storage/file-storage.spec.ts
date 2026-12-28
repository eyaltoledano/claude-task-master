/**
 * Tests for FileStorage: changes made at the same time by several storage
 * instances (one per Task Master process) must not overwrite each other
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Task } from '../../../../common/types/index.js';
import { ComplexityReportManager } from '../../../reports/managers/complexity-report-manager.js';
import { FileStorage } from './file-storage.js';

const createTask = (id: string, subtasks: unknown[] = []): Task =>
	({
		id,
		title: `Task ${id}`,
		description: '',
		status: 'pending',
		priority: 'medium',
		dependencies: [],
		details: '',
		testStrategy: '',
		subtasks
	}) as unknown as Task;

describe('FileStorage concurrent changes', () => {
	let projectPath: string;
	let tasksPath: string;
	let storages: FileStorage[];

	beforeEach(async () => {
		projectPath = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-file-storage-'));
		tasksPath = path.join(projectPath, '.taskmaster', 'tasks', 'tasks.json');
		storages = [1, 2, 3].map(() => new FileStorage(projectPath));
		await storages[0].saveTasks([
			createTask('1', [
				{ id: 1, parentId: '1', title: 'Subtask', status: 'pending' }
			]),
			createTask('2'),
			createTask('3')
		]);
	});

	afterEach(async () => {
		vi.restoreAllMocks();
		await Promise.all(storages.map((storage) => storage.close()));
		fs.rmSync(projectPath, { recursive: true, force: true });
	});

	it('keeps every status change', async () => {
		await Promise.all([
			storages[0].updateTaskStatus('1.1', 'in-progress'),
			storages[1].updateTaskStatus('2', 'done'),
			storages[2].updateTaskStatus('3', 'done')
		]);

		const tasks = await storages[0].loadTasks();
		expect(tasks.map((task) => task.status)).toEqual([
			'in-progress',
			'done',
			'done'
		]);
		expect(tasks[0].subtasks[0].status).toBe('in-progress');
	});

	it('keeps an update, an append and a delete', async () => {
		await Promise.all([
			storages[0].updateTask('1', { title: 'Renamed' }),
			storages[1].appendTasks([createTask('4')]),
			storages[2].deleteTask('3')
		]);

		const tasks = await storages[0].loadTasks();
		expect(tasks.map((task) => task.id)).toEqual(['1', '2', '4']);
		expect(tasks[0].title).toBe('Renamed');
	});

	it('does not hold up other writers while a complexity report is read', async () => {
		let finishReading!: () => void;
		vi.spyOn(
			ComplexityReportManager.prototype,
			'loadReport'
		).mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finishReading = () => resolve(null);
				})
		);

		const slow = storages[0].updateTaskStatus('2', 'done');
		await vi.waitFor(() => expect(finishReading).toBeDefined());
		await storages[1].updateTaskStatus('3', 'done');
		finishReading();
		await slow;

		const tasks = await storages[0].loadTasks();
		expect(tasks.map((task) => task.status)).toEqual([
			'pending',
			'done',
			'done'
		]);
	});

	it('does not rewrite the file when the status is already set', async () => {
		const before = fs.statSync(tasksPath, { bigint: true });

		const result = await storages[0].updateTaskStatus('2', 'pending');

		expect(result).toMatchObject({ success: true, oldStatus: 'pending' });
		const after = fs.statSync(tasksPath, { bigint: true });
		expect([after.ino, after.mtimeNs]).toEqual([before.ino, before.mtimeNs]);
	});

	it('does not create a tasks file for a task that does not exist', async () => {
		fs.rmSync(tasksPath);

		await expect(storages[0].updateTaskStatus('1', 'done')).rejects.toThrow(
			'Task 1 not found'
		);
		expect(fs.existsSync(tasksPath)).toBe(false);
	});
});
