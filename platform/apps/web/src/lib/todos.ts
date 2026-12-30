import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { CreateTodoInput, DashboardStats, Todo, TodoColor, UpdateTodoInput } from '@qbank/shared';
import { api, errorMessage } from './api';
import { keys } from './queries';

// Calendar chips: a coloured left rule on paper, like a tab stuck into a notebook.
export const TODO_COLOR_CLASSES: Record<TodoColor, { chip: string; dot: string; swatch: string }> = {
  blue: { chip: 'border-l-[#23477a] bg-[#23477a]/8 text-[#1d3b66] dark:border-l-[#9bb8e3] dark:text-[#c3d4ee]', dot: 'bg-[#23477a] dark:bg-[#9bb8e3]', swatch: 'bg-[#23477a]' },
  green: { chip: 'border-l-[#176a45] bg-[#176a45]/8 text-[#135a3a] dark:border-l-[#7cc9a0] dark:text-[#b4e0c7]', dot: 'bg-[#176a45] dark:bg-[#7cc9a0]', swatch: 'bg-[#176a45]' },
  amber: { chip: 'border-l-[#a8620a] bg-[#a8620a]/10 text-[#7d4907] dark:border-l-[#e0a145] dark:text-[#ecc790]', dot: 'bg-[#a8620a] dark:bg-[#e0a145]', swatch: 'bg-[#a8620a]' },
  red: { chip: 'border-l-[#c8361f] bg-[#c8361f]/8 text-[#a22c19] dark:border-l-[#f0694f] dark:text-[#f5a998]', dot: 'bg-[#c8361f] dark:bg-[#f0694f]', swatch: 'bg-[#c8361f]' },
  violet: { chip: 'border-l-[#6b3a6e] bg-[#6b3a6e]/8 text-[#5a305c] dark:border-l-[#d1a3d3] dark:text-[#e3c8e4]', dot: 'bg-[#6b3a6e] dark:bg-[#d1a3d3]', swatch: 'bg-[#6b3a6e]' },
  slate: { chip: 'border-l-[#4a4740] bg-[#4a4740]/8 text-[#3a3832] dark:border-l-[#bdb6a6] dark:text-[#d8d2c4]', dot: 'bg-[#4a4740] dark:bg-[#bdb6a6]', swatch: 'bg-[#4a4740]' },
};

function patchTodoCaches(qc: ReturnType<typeof useQueryClient>, id: string, patch: Partial<Todo>) {
  qc.setQueriesData<Todo[]>({ queryKey: ['todos'] }, (old) => old?.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  qc.setQueryData<DashboardStats>(keys.dashboard, (old) =>
    old ? { ...old, todayTodos: old.todayTodos.map((t) => (t.id === id ? { ...t, ...patch } : t)) } : old,
  );
}

export function useTodoMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['todos'] });
    void qc.invalidateQueries({ queryKey: keys.dashboard });
  };

  const create = useMutation({
    mutationFn: (body: CreateTodoInput) => api.post<Todo>('/todos', body),
    onSuccess: () => {
      toast.success('Todo added');
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const update = useMutation({
    mutationFn: ({ id, ...body }: UpdateTodoInput & { id: string }) => api.patch<Todo>(`/todos/${id}`, body),
    onMutate: ({ id, done, dueAt }) => {
      const patch: Partial<Todo> = {};
      if (done !== undefined) patch.doneAt = done ? new Date().toISOString() : null;
      if (dueAt) patch.dueAt = dueAt;
      if (Object.keys(patch).length) patchTodoCaches(qc, id, patch);
    },
    onSuccess: (_t, vars) => {
      if (vars.done === true) toast.success('Nice, marked as done');
      invalidate();
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      invalidate();
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/todos/${id}`),
    onSuccess: () => {
      toast.success('Todo deleted');
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const studyPlan = useMutation({
    mutationFn: (body: { startDate: string; remindHour: number | null }) => api.post<{ created: number }>('/todos/study-plan', body),
    onSuccess: (r) => {
      toast.success('Study plan created', { description: `${r.created} sessions added to your calendar.` });
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return { create, update, remove, studyPlan };
}
