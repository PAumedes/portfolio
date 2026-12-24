export async function databaseAnswers(db: D1Database): Promise<boolean> {
  try {
    await db.prepare('SELECT 1 FROM series LIMIT 1').first();
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}
