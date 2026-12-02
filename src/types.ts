export type CategoryId = 'reserve' | 'refund' | 'landlord' | 'work' | 'decline' | 'public';

export interface Category {
  id: CategoryId;
  label: string;
  emoji: string;
}

export interface Blank {
  /** 대본 안의 {key} 자리에 들어가요. 같은 key는 다른 대본과 값을 공유해요(예: name). */
  key: string;
  label: string;
  placeholder: string;
}

export interface Rebuttal {
  q: string;
  a: string;
}

/** 설계서의 ScenarioScript 형식: 3줄 대본 + 예상 질문 + 문자 대안 */
export interface ScenarioScript {
  id: string;
  category: CategoryId;
  title: string;
  emoji: string;
  situation: string;
  blanks: Blank[];
  script: {
    greeting: string;
    purpose: string;
    closing: string;
  };
  rebuttals: Rebuttal[];
  sms: {
    polite: string;
    short: string;
  };
}

export type TypeId = 'pro' | 'warmup' | 'text' | 'firststep';

export interface TestOption {
  label: string;
  type: TypeId;
}

export interface TestQuestion {
  id: number;
  question: string;
  options: TestOption[];
}

export interface ResultType {
  id: TypeId;
  name: string;
  emoji: string;
  tagline: string;
  description: string;
  tip: string;
  recommendedScenarioId: string;
  colors: [string, string];
}

export interface PhobiaTest {
  questions: TestQuestion[];
  /** 동점일 때 먼저 나오는 순서 */
  tieBreak: TypeId[];
  types: Record<TypeId, ResultType>;
}
