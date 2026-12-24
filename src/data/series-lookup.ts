export const noSeries = (id: number) => `No series with id ${id}`;

export async function seriesExists(db: D1Database, id: number): Promise<boolean> {
  return (await db.prepare('SELECT id FROM series WHERE id = ?').bind(id).first()) !== null;
}
