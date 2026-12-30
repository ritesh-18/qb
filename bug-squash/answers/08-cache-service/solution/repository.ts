import { NotFoundError, TransientError } from './errors';

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface UserSettings {
  theme: 'light' | 'dark';
  locale: string;
}

/**
 * Fake of the slow database layer. Counts calls so tests can see whether
 * the cache did its job, and can be told to fail the next N calls.
 */
export class UserRepository {
  private readonly users = new Map<string, User>();
  /** Settings are per tenant and per user: key is `${tenant}/${userId}`. */
  private readonly settings = new Map<string, UserSettings>();
  calls = 0;
  private failuresLeft = 0;

  seedUser(user: User): void {
    this.users.set(user.id, { ...user });
  }

  seedSettings(tenant: string, userId: string, settings: UserSettings): void {
    this.settings.set(`${tenant}/${userId}`, { ...settings });
  }

  /** The next `count` calls throw TransientError, like a database failover. */
  failNext(count: number): void {
    this.failuresLeft = count;
  }

  async getUser(id: string): Promise<User> {
    await this.roundTrip();
    const user = this.users.get(id);
    if (!user) throw new NotFoundError(`user ${id}`);
    return { ...user };
  }

  async updateUser(id: string, patch: Partial<Omit<User, 'id'>>): Promise<User> {
    await this.roundTrip();
    const user = this.users.get(id);
    if (!user) throw new NotFoundError(`user ${id}`);
    const updated = { ...user, ...patch, id };
    this.users.set(id, updated);
    return { ...updated };
  }

  async getSettings(tenant: string, userId: string): Promise<UserSettings> {
    await this.roundTrip();
    const found = this.settings.get(`${tenant}/${userId}`);
    if (!found) throw new NotFoundError(`settings for ${tenant}/${userId}`);
    return { ...found };
  }

  private async roundTrip(): Promise<void> {
    this.calls++;
    await Promise.resolve();
    if (this.failuresLeft > 0) {
      this.failuresLeft--;
      throw new TransientError();
    }
  }
}
