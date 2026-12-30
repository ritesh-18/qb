import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CreateTodoSchema, StudyPlanSchema, UpdateTodoSchema } from '@qbank/shared';
import { CurrentUser, type UserRow, Zod } from '../common/http.js';
import { TodosService } from './todos.service.js';

const Range = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

@Controller('todos')
export class TodosController {
  constructor(private readonly todos: TodosService) {}

  @Get()
  list(@CurrentUser() user: UserRow, @Query(new Zod(Range)) q: z.infer<typeof Range>) {
    const now = new Date();
    const from = q.from ? new Date(q.from) : new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const to = q.to ? new Date(q.to) : new Date(now.getFullYear(), now.getMonth() + 2, 1);
    return this.todos.list(user, from, to);
  }

  @Post()
  create(@CurrentUser() user: UserRow, @Body(new Zod(CreateTodoSchema)) body: z.infer<typeof CreateTodoSchema>) {
    return this.todos.create(user, body);
  }

  @Post('study-plan')
  @HttpCode(200)
  plan(@CurrentUser() user: UserRow, @Body(new Zod(StudyPlanSchema)) body: z.infer<typeof StudyPlanSchema>) {
    return this.todos.studyPlan(user, body);
  }

  @Patch(':id')
  update(@CurrentUser() user: UserRow, @Param('id', ParseUUIDPipe) id: string, @Body(new Zod(UpdateTodoSchema)) body: z.infer<typeof UpdateTodoSchema>) {
    return this.todos.update(user, id, body);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: UserRow, @Param('id', ParseUUIDPipe) id: string) {
    await this.todos.remove(user, id);
    return { ok: true };
  }
}
