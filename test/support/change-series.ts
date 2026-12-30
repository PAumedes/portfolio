/** What someone else writes to a series, to set a test up. */
import { env } from 'cloudflare:workers';
import { seriesRepository } from '../../src/data/series';
import type { Series } from '../../src/domain/series';

export async function changeSeries(id: number, changes: Partial<Series>): Promise<void> {
  const written = await seriesRepository(env.DB).updateIf(id, {}, changes);
  if (!written) throw new Error(`No series ${id}`);
}
