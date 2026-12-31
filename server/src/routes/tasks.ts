import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { NewCompletion, TaskDetails, Tasks } from '@home-keeper/shared';
import { BUILT_IN_TASKS } from '@home-keeper/shared/built-in-tasks';
import { danishMonth } from '@home-keeper/shared/schedule';
import { Type } from 'typebox';
import type { Store } from '../db/store.ts';
import { ApiError } from '../errors.ts';

const Params = Type.Object({ home: Type.String() });
const TaskParams = Type.Object({ home: Type.String(), task: Type.String() });
const CompletionParams = Type.Object({
  home: Type.String(),
  task: Type.String(),
  year: Type.Integer(),
  month: Type.Integer({ minimum: 1, maximum: 12 }),
});
const response = { 200: Tasks };

/** Part of `homeRoutes`, so only for people in the home. Every answer is the whole new state. */
export function taskRoutes(store: Store): FastifyPluginAsyncTypebox {
  const tasksOf = (home: string, person: string): Tasks => {
    const { type } = store.home(home);
    const { language } = store.me(person);
    const from = store.homeStart(home);
    const hidden = store.hiddenTasks(home);
    const builtIn = BUILT_IN_TASKS.filter((t) => t.homes.includes(type)).map((task) => {
      const [title, description] = task[language];
      return { id: task.id, title, description, months: [...task.months], from, builtIn: true };
    });
    const own = store.ownTasks(home).map((task) => ({ ...task, builtIn: false }));
    const now = danishMonth(Date.now());
    return {
      now,
      tasks: [...builtIn, ...own].map((task) => ({ ...task, hidden: hidden.has(task.id) })),
      completions: store.completions(home, now.year - 1),
    };
  };

  return async (app) => {
    app.get('/tasks', { schema: { params: Params, response } }, async ({ params, person }) =>
      tasksOf(params.home, person)
    );

    app.post(
      '/tasks',
      { schema: { params: Params, body: TaskDetails, response } },
      async ({ params, body, person }) => {
        store.addOwnTask(params.home, body);
        return tasksOf(params.home, person);
      }
    );

    app.put(
      '/tasks/:task',
      { schema: { params: TaskParams, body: TaskDetails, response } },
      async ({ params, body, person }) => {
        if (!store.changeOwnTask(params.home, params.task, body)) throw new ApiError(404, 'not-found');
        return tasksOf(params.home, person);
      }
    );

    app.delete(
      '/tasks/:task',
      { schema: { params: TaskParams, response } },
      async ({ params, person }) =>
        store.transaction(() => {
          if (!store.deleteOwnTask(params.home, params.task)) throw new ApiError(404, 'not-found');
          return tasksOf(params.home, person);
        })
    );

    // Hiding is for built-in tasks. Own tasks can be deleted

    app.put(
      '/hidden-tasks/:task',
      { schema: { params: TaskParams, response } },
      async ({ params, person }) => {
        if (!BUILT_IN_TASKS.some((t) => t.id === params.task)) throw new ApiError(404, 'not-found');
        store.hideTask(params.home, params.task);
        return tasksOf(params.home, person);
      }
    );

    app.delete(
      '/hidden-tasks/:task',
      { schema: { params: TaskParams, response } },
      async ({ params, person }) => {
        store.showTask(params.home, params.task);
        return tasksOf(params.home, person);
      }
    );

    app.put(
      '/completions/:task/:year/:month',
      { schema: { params: CompletionParams, body: NewCompletion, response } },
      async ({ params, body, person }) => {
        const { home, task: id, year, month } = params;
        const { tasks, now } = tasksOf(home, person);
        const task = tasks.find((t) => t.id === id);
        if (!task) throw new ApiError(404, 'not-found');
        if (!task.months.includes(month) || Math.abs(year - now.year) > 1) {
          throw new ApiError(400, 'bad-request');
        }
        store.complete(home, id, { year, month }, body.status, person);
        return tasksOf(home, person);
      }
    );

    app.delete(
      '/completions/:task/:year/:month',
      { schema: { params: CompletionParams, response } },
      async ({ params, person }) => {
        store.undoCompletion(params.home, params.task, params);
        return tasksOf(params.home, person);
      }
    );
  };
}
