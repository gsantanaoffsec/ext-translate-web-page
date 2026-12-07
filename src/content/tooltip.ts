import type { Change } from '../core/dom.ts';

export function originalTooltip(changes: Map<Element, { change: Change; original: string }>): () => void {
  let host: HTMLDivElement | undefined;
  let box: HTMLDivElement | undefined;
  let target: Element | undefined;

  function hide(): void {
    if (host) host.style.display = 'none';
    target = undefined;
  }

  function show(event: PointerEvent): void {
    let element = event.target instanceof Element ? event.target : null;
    while (element && !changes.has(element)) element = element.parentElement;
    if (!element) { hide(); return; }
    if (element === target) return;
    const original = changes.get(element)!.original.trim();
    if (!original) { hide(); return; }
    if (!host) {
      host = document.createElement('div');
      host.dataset.contextoTooltip = '';
      host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;pointer-events:none';
      const shadow = host.attachShadow({ mode: 'closed' });
      box = document.createElement('div');
      box.style.cssText = 'box-sizing:border-box;max-width:min(460px,calc(100vw - 16px));max-height:46vh;overflow:auto;' +
        'font:13px/1.5 system-ui,sans-serif;background:#142923;color:#fff;padding:9px 13px;border-radius:7px;' +
        'box-shadow:0 3px 15px #0005;white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:none';
      shadow.append(box);
      document.documentElement.append(host);
    }
    target = element;
    box!.textContent = original;
    host.style.display = 'block';
    const bounds = box!.getBoundingClientRect();
    host.style.left = Math.max(8, Math.min(event.clientX + 12, innerWidth - bounds.width - 8)) + 'px';
    host.style.top = Math.max(8, Math.min(event.clientY + 16, innerHeight - bounds.height - 8)) + 'px';
  }

  document.addEventListener('pointerover', show, { passive: true });
  document.addEventListener('pointerleave', hide);
  window.addEventListener('scroll', hide, { capture: true, passive: true });

  return () => {
    document.removeEventListener('pointerover', show);
    document.removeEventListener('pointerleave', hide);
    window.removeEventListener('scroll', hide, true);
    host?.remove();
  };
}
