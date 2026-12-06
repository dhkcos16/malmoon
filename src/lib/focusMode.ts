/**
 * 손가락으로 탭한 버튼은 포커스가 그대로 남아서, 포커스 링이 탭 뒤에도 계속 보여요
 * (예: 즐겨찾기 별을 눌렀다 취소해도 주황 원이 남음).
 * 마지막 입력이 터치·마우스면 <html data-input="pointer">, 키보드면 "keyboard"로 표시해서
 * CSS가 키보드로 이동할 때만 포커스 링을 그리게 해요.
 */
export function trackInputMode(root: HTMLElement = document.documentElement) {
  const set = (mode: 'pointer' | 'keyboard') => {
    if (root.dataset.input !== mode) root.dataset.input = mode;
  };
  set('pointer');
  const onPointer = () => set('pointer');
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Tab' || e.key.startsWith('Arrow') || e.key === 'Enter' || e.key === ' ') set('keyboard');
  };
  window.addEventListener('pointerdown', onPointer, true);
  window.addEventListener('keydown', onKey, true);
  return () => {
    window.removeEventListener('pointerdown', onPointer, true);
    window.removeEventListener('keydown', onKey, true);
  };
}
