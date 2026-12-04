import categoriesJson from '../data/categories.json';
import scenariosJson from '../data/scenarios.json';
import testJson from '../data/phobiaTest.json';
import type { Category, PhobiaTest, ScenarioScript } from '../types';
import { getAiScript, isAiId } from './ai';

export const categories = categoriesJson as Category[];
export const scenarios = scenariosJson as ScenarioScript[];
export const phobiaTest = testJson as PhobiaTest;

const byId = new Map(scenarios.map((s) => [s.id, s]));
/** 정적 대본 30종, 없으면 기기에 저장된 AI 대본(ai-로 시작)에서 찾아요. */
export function getScenario(id: string): ScenarioScript | undefined {
  return byId.get(id) ?? (isAiId(id) ? getAiScript(id) : undefined);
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
