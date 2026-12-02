import categoriesJson from '../data/categories.json';
import scenariosJson from '../data/scenarios.json';
import testJson from '../data/phobiaTest.json';
import type { Category, PhobiaTest, ScenarioScript } from '../types';

export const categories = categoriesJson as Category[];
export const scenarios = scenariosJson as ScenarioScript[];
export const phobiaTest = testJson as PhobiaTest;

const byId = new Map(scenarios.map((s) => [s.id, s]));
export function getScenario(id: string): ScenarioScript | undefined {
  return byId.get(id);
}

export function categoryOf(id: string): Category | undefined {
  return categories.find((c) => c.id === id);
}

export function searchScenarios(query: string, categoryId: string | null): ScenarioScript[] {
  const q = query.trim().replace(/\s+/g, '');
  return scenarios.filter((s) => {
    if (categoryId && s.category !== categoryId) return false;
    if (!q) return true;
    const hay = `${s.title}${s.situation}${categoryOf(s.category)?.label ?? ''}`.replace(/\s+/g, '');
    return hay.includes(q);
  });
}
