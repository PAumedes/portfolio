import { beforeEach, describe, expect, it } from 'vitest';
import { settingsRepository, type SettingsRepository } from '../../src/data/settings';
import { freshDatabase } from '../support/database';

let settings: SettingsRepository;

beforeEach(async () => {
  settings = settingsRepository(await freshDatabase());
});

describe('settings repository', () => {
  it('reads every setting as empty before it is written', async () => {
    expect(await settings.read()).toEqual({ about_es: '', about_en: '', email: '', instagram: '' });
  });

  it('writes and overwrites settings, leaving the others alone', async () => {
    await settings.write({ email: 'first@example.com', about_es: 'Hola' });
    await settings.write({ email: 'second@example.com' });

    expect(await settings.read()).toEqual({
      about_es: 'Hola',
      about_en: '',
      email: 'second@example.com',
      instagram: '',
    });
  });

  it('accepts writing nothing', async () => {
    await expect(settings.write({})).resolves.toBeUndefined();
  });
});
