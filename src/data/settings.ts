import { SETTING_KEYS, type Settings } from '../domain/settings';

export interface SettingsRepository {
  /** Every setting; empty when never written. */
  read(): Promise<Settings>;
  write(changes: Partial<Settings>): Promise<void>;
}

export function settingsRepository(db: D1Database): SettingsRepository {
  return {
    async read() {
      const { results } = await db
        .prepare('SELECT key, value FROM setting')
        .all<{ key: string; value: string }>();
      const stored = new Map(results.map(({ key, value }) => [key, value]));
      return Object.fromEntries(
        SETTING_KEYS.map((key) => [key, stored.get(key) ?? '']),
      ) as Settings;
    },

    async write(changes) {
      const upsert = db.prepare(
        'INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      );
      const statements = SETTING_KEYS.flatMap((key) => {
        const value = changes[key];
        return value === undefined ? [] : [upsert.bind(key, value)];
      });
      if (statements.length > 0) await db.batch(statements);
    },
  };
}
