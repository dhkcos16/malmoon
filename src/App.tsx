import { useRoute } from './lib/router';
import { HomePage } from './pages/HomePage';
import { ScriptPage } from './pages/ScriptPage';
import { TestPage } from './pages/TestPage';
import { ResultPage } from './pages/ResultPage';
import { CallPage } from './pages/CallPage';
import { AiPage } from './pages/AiPage';

export function App() {
  const route = useRoute();
  switch (route.name) {
    case 'script':
      return <ScriptPage key={route.id} id={route.id} read={route.read} />;
    case 'call':
      return <CallPage key={route.id} id={route.id} />;
    case 'ai':
      return <AiPage initial={route.q} />;
    case 'test':
      return <TestPage />;
    case 'result':
      return <ResultPage type={route.type} />;
    default:
      return <HomePage />;
  }
}
