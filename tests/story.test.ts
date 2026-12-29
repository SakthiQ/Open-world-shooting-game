import { describe, expect, it } from 'vitest';
import { opening, watched } from '../src/graphics/film';
import { blockers, groundAt, inWater, isInside } from '../src/rules/meadow';
import { distance } from '../src/rules/maths';
import { load, save } from '../src/rules/save';
import { goals, pages, Story } from '../src/rules/story';
import { idle, World } from '../src/rules/world';

const still = { x: 0, z: 0, run: false, crouch: false };

describe('Tom’s trail', () => {
  it('goes from the notebook to the last page', () => {
    const story = new Story();
    const seen = [story.step];
    story.tookPelt();
    expect(story.step).toBe('notebook');
    story.turnPage(); seen.push(story.step);
    story.tookPelt(); seen.push(story.step);
    story.slept(0);
    expect(story.step).toBe('rest');
    story.slept(1); seen.push(story.step);
    story.turnPage(); seen.push(story.step);
    story.turnPage(); seen.push(story.step);
    expect(seen).toEqual(['notebook', 'hunt', 'rest', 'creek', 'forest', 'done']);
    expect(story.read).toBe(3);
    expect(story.page).toBeUndefined();
  });

  it('asks for another hunt when the pelts are lost', () => {
    const story = new Story();
    story.turnPage();
    story.tookPelt();
    story.lostPelts();
    expect(story.step).toBe('hunt');
  });

  it('leaves every page where it can be reached', () => {
    for (const page of Object.values(pages)) {
      expect(isInside(page, 5)).toBe(true);
      expect(inWater(page.x, page.z)).toBe(false);
      for (const b of blockers) if (b.kind !== 'camp') expect(distance(page, b)).toBeGreaterThan(b.radius + 0.5);
    }
    for (const { title } of Object.values(goals)) expect(title.length).toBeLessThan(34);
  });

  it('reads the notebook with E, once, and only from close by', () => {
    const world = new World(5, 'hunt');
    world.tick(0.1, still, { ...idle, use: true });
    expect(world.reading).toBeUndefined();
    Object.assign(world.hunter, { x: pages.notebook!.x - 1, z: pages.notebook!.z });
    world.tick(0.1, still, { ...idle, use: true });
    expect(world.reading?.title).toContain('9 August');
    expect(world.happenings.filter((h) => h.what === 'read')).toHaveLength(1);
    expect(world.story.step).toBe('hunt');
  });

  it('is saved, and older hunts start it from the beginning', () => {
    const world = new World(5, 'hunt');
    world.story.opened = true;
    world.story.turnPage();
    const saved = JSON.parse(JSON.stringify(save(world)));
    expect(load(saved).story).toMatchObject({ step: 'hunt', opened: true });
    delete saved.story;
    expect(load(saved).story).toMatchObject({ step: 'notebook', opened: false });
  });
});

describe('the films', () => {
  it('give enough time to read the words, and stay above the ground', () => {
    for (const shot of [...opening, ...watched]) {
      const words = `${shot.title ?? ''} ${shot.words}`.trim().split(/\s+/).length;
      expect(shot.seconds, shot.words).toBeGreaterThan(words / 3.2);
      for (const p of [shot.from, shot.to]) expect(Number.isFinite(groundAt(p.x, p.z)) && p.up > 0.5).toBe(true);
    }
  });
});
