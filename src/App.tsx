import { useRoute } from './lib/router';
import { HomePage } from './pages/HomePage';
import { ScriptPage } from './pages/ScriptPage';
import { TestPage } from './pages/TestPage';
import { ResultPage } from './pages/ResultPage';

export function App() {
  const route = useRoute();
  switch (route.name) {
    case 'script':
      return <ScriptPage key={route.id} id={route.id} read={route.read} />;
    case 'test':
      return <TestPage />;
    case 'result':
      return <ResultPage type={route.type} />;
    default:
      return <HomePage />;
  }
}
