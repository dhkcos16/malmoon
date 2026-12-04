import { useEffect, useState } from 'react';

/**
 * 해시 기반 라우터. 화면 이동마다 history 항목이 쌓여서
 * 토스 내비게이션 바·안드로이드 뒤로가기가 이전 화면으로 돌아가고, 첫 화면에서는 미니앱이 닫혀요.
 */
export type Route =
  | { name: 'home' }
  | { name: 'script'; id: string; read: boolean }
  | { name: 'call'; id: string }
  | { name: 'ai'; q: string }
  | { name: 'test' }
  | { name: 'result'; type: string };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '').split('?')[0];
  const parts = path.split('/').filter(Boolean);
  if (parts[0] === 's' && parts[1] && parts[2] === 'call') {
    return { name: 'call', id: decodeURIComponent(parts[1]) };
  }
  if (parts[0] === 's' && parts[1]) {
    return { name: 'script', id: decodeURIComponent(parts[1]), read: parts[2] === 'read' };
  }
  if (parts[0] === 'ai') {
    const q = new URLSearchParams(hash.split('?')[1] ?? '').get('q') ?? '';
    return { name: 'ai', q };
  }
  if (parts[0] === 'test') return { name: 'test' };
  if (parts[0] === 'result' && parts[1]) return { name: 'result', type: parts[1] };
  return { name: 'home' };
}

export function navigate(path: string, opts: { replace?: boolean } = {}) {
  const url = `${window.location.pathname}${window.location.search}#${path}`;
  if (opts.replace) {
    window.history.replaceState(null, '', url);
  } else {
    window.history.pushState(null, '', url);
  }
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  window.scrollTo(0, 0);
}

export function goBack() {
  window.history.back();
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    window.addEventListener('popstate', onChange);
    return () => {
      window.removeEventListener('hashchange', onChange);
      window.removeEventListener('popstate', onChange);
    };
  }, []);
  return route;
}

/**
 * 공유 링크(intoss://malmoon?screen=test&utm_...)로 들어왔을 때 첫 화면을 정해요.
 * 홈을 history 맨 아래에 깔아 두어 뒤로가기를 누르면 홈으로 돌아와요.
 */
export function applyDeepLink() {
  if (window.location.hash && window.location.hash !== '#/' && window.location.hash !== '#') return;
  const q = new URLSearchParams(window.location.search);
  const screen = q.get('screen');
  const scenario = q.get('scenario');
  let target: string | null = null;
  if (screen === 'test') target = '/test';
  else if (scenario) target = `/s/${encodeURIComponent(scenario)}`;
  if (!target) return;
  const base = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, '', `${base}#/`);
  window.history.pushState(null, '', `${base}#${target}`);
}
