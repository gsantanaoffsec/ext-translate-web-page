export const BLOCKS = 'p,li,h1,h2,h3,h4,h5,h6,blockquote,dt,dd,figcaption,td,th,summary,div';
export const HEADINGS = 'h1,h2,h3,h4,h5,h6,[role=heading]';
export const PROTECTED = [
  'pre', 'code', 'kbd', 'samp', 'textarea', 'input', '[contenteditable]', 'script', 'style',
  'select', 'button', 'svg', 'math', 'iframe', 'template', 'noscript', '[translate=no]',
  '[hidden]', '[aria-hidden=true]', '[role=textbox]', '[role=log]',
  '.monaco-editor', '.CodeMirror', '.cm-editor', '.ace_editor', '.xterm',
  '.terminal', '.terminal-output', '.terminal-container', '.react-terminal', '.code-editor', '.code-block',
  '.shiki', '.hljs', '[data-testid=terminal i]', '[data-testid=code-editor i]',
  '[aria-label=terminal i]', '[aria-label="code editor" i]',
  '[data-terminal]', '[data-code-editor]', '[data-contexto-tooltip]',
].join(',');
const inline = 'a,abbr,b,bdi,bdo,big,cite,data,del,dfn,em,font,i,ins,label,mark,q,ruby,rt,rp,s,small,span,strike,strong,sub,sup,time,tt,u,var,[role=link]';

type Gap = { parent: Element; before: ChildNode | null; nodes: Text[]; original: string };
type Snapshot = { block: Element; gaps: Gap[]; nodes: Node[]; opaqueAfter: ReadonlySet<number> };
type Edit = { node: Text; original: string | null; translated: string };
export type Change = { original: Snapshot; current: Snapshot; edits: Edit[] };

export function capture(block: Element): Snapshot {
  const gaps: Gap[] = [];
  const nodes: Node[] = [];
  const opaqueAfter = new Set<number>();
  function visit(parent: Element): void {
    let current: Text[] = [];
    function boundary(before: ChildNode | null): void {
      gaps.push({ parent, before, nodes: current, original: current.map(node => node.data).join('') });
      current = [];
    }
    for (const child of parent.childNodes) {
      nodes.push(child);
      if (child.nodeType === 3) {
        current.push(child as Text);
        continue;
      }
      if (child.nodeType === 8) continue;
      boundary(child);
      if (child.nodeType === 1) {
        const element = child as Element;
        if (element.matches(inline) && !element.matches(PROTECTED) && !element.matches(HEADINGS) && !element.shadowRoot) {
          visit(element);
          continue;
        }
      }
      opaqueAfter.add(gaps.length - 1);
    }
    boundary(null);
  }
  visit(block);
  return { block, gaps, nodes, opaqueAfter };
}

export function isCurrent(snapshot: Snapshot): boolean {
  if (!snapshot.block.isConnected || snapshot.block.closest(PROTECTED)) return false;
  const fresh = capture(snapshot.block);
  return fresh.nodes.length === snapshot.nodes.length && fresh.gaps.length === snapshot.gaps.length &&
    fresh.nodes.every((node, index) => node === snapshot.nodes[index]) &&
    fresh.gaps.every((gap, index) => gap.original === snapshot.gaps[index].original &&
      gap.parent === snapshot.gaps[index].parent && gap.before === snapshot.gaps[index].before);
}

export function apply(snapshot: Snapshot, translated: string[]): Change {
  if (translated.length !== snapshot.gaps.length || !isCurrent(snapshot)) throw Error('Bloco alterado');
  const edits: Edit[] = [];
  snapshot.gaps.forEach((gap, index) => {
    if (gap.original === translated[index]) return;
    if (gap.nodes.length) {
      gap.nodes.forEach((node, offset) => {
        const value = offset === 0 ? translated[index] : '';
        if (node.data === value) return;
        edits.push({ node, original: node.data, translated: value });
        node.data = value;
      });
    } else if (translated[index]) {
      const node = gap.parent.ownerDocument.createTextNode(translated[index]);
      gap.parent.insertBefore(node, gap.before);
      edits.push({ node, original: null, translated: node.data });
    }
  });
  return { original: snapshot, current: capture(snapshot.block), edits };
}

export function revert(change: Change): void {
  for (const { node, original, translated } of change.edits) {
    if (!change.original.block.contains(node) || node.data !== translated) continue;
    if (original === null) node.remove();
    else node.data = original;
  }
}
