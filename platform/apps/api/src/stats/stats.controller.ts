import { Controller, Get } from '@nestjs/common';
import { CurrentUser, type UserRow } from '../common/http.js';
import { StatsService } from './stats.service.js';

@Controller()
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get('stats/dashboard')
  dashboard(@CurrentUser() user: UserRow) {
    return this.stats.dashboard(user);
  }

  @Get('leaderboard')
  leaderboard(@CurrentUser() user: UserRow) {
    return this.stats.leaderboard(user);
  }
}
