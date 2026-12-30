import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import pg from 'pg';
import { createDb, createPool, DB } from './db.js';

const POOL = Symbol('PG_POOL');

@Global()
@Module({
  providers: [
    { provide: POOL, useFactory: () => createPool() },
    { provide: DB, inject: [POOL], useFactory: (pool: pg.Pool) => createDb(pool) },
  ],
  exports: [DB, POOL],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(POOL) private readonly pool: pg.Pool) {}
  async onApplicationShutdown() {
    await this.pool.end();
  }
}

export { POOL };
