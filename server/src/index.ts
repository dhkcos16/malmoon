import { handle, type Env } from './handler';

// Worker 진입점에는 기본 내보내기만 둬요(이름 있는 내보내기는 workerd가 진입점으로 읽어요).
export default {
  fetch: (req: Request, env: Env) => handle(req, env),
} satisfies ExportedHandler<Env>;
