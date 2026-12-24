import { beforeEach, describe, expect, it } from 'vitest';
import { peopleRepository, type PeopleRepository } from '../../src/data/people';
import { person } from '../support/builders';
import { freshDatabase } from '../support/database';
import { errorOf, valueOf } from '../support/result';

let people: PeopleRepository;

beforeEach(async () => {
  people = peopleRepository(await freshDatabase());
});

describe('people repository', () => {
  it('finds a created person by slug', async () => {
    const id = valueOf(await people.create(person('Ana Inventada')));

    expect(await people.findBySlug('ana-inventada')).toEqual({
      id,
      name: 'Ana Inventada',
      slug: 'ana-inventada',
      url: null,
    });
    expect(await people.findBySlug('nobody')).toBeNull();
  });

  it('refuses a second person with the same slug', async () => {
    await people.create(person('Ana'));

    expect(errorOf(await people.create(person('ANA')))).toContain('already');
  });

  it('updates a person', async () => {
    const id = valueOf(await people.create(person('Ana')));

    valueOf(await people.update(id, person('Ana Maria', 'https://example.com/am')));

    expect(await people.findBySlug('ana-maria')).toMatchObject({ url: 'https://example.com/am' });
  });

  it('leaves everyone else alone when updating or deleting one person', async () => {
    const ana = valueOf(await people.create(person('Ana')));
    await people.create(person('Berta'));
    const carla = valueOf(await people.create(person('Carla')));
    const berta = await people.findBySlug('berta');

    valueOf(await people.update(ana, person('Ana Maria', 'https://example.com/am')));
    valueOf(await people.delete(carla));

    expect(await people.findBySlug('berta')).toEqual(berta);
    expect(await people.findBySlug('ana-maria')).toMatchObject({ id: ana });
  });

  it('refuses to update onto the slug of someone else', async () => {
    await people.create(person('Ana'));
    const id = valueOf(await people.create(person('Berta')));

    expect(errorOf(await people.update(id, person('Ana')))).toContain('already');
  });

  it('deletes a person without credits', async () => {
    const id = valueOf(await people.create(person('Ana')));

    valueOf(await people.delete(id));

    expect(await people.findBySlug('ana')).toBeNull();
  });

  it('reports a person that does not exist', async () => {
    expect(errorOf(await people.update(99, person('Ana')))).toContain('No person');
    expect(errorOf(await people.delete(99))).toContain('No person');
  });
});
