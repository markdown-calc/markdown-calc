import { processMarkdown, type Diagnostic } from 'markdown-calc';
import examples from 'virtual:examples';
import { renderPreview } from './preview.ts';
import { decodeState, encodeState, type PlaygroundState } from './share.ts';

/** Shown on first visit: the results are empty, so the recalculation is visible at once. */
const WELCOME = `# Welcome to markdown-calc

Formulas live in the comment below the table. Change a quantity or a price and watch the
**Output** and the **Preview**.

| Item      | Qty | Price | Total |
|-----------|----:|------:|------:|
| Coffee    |   3 |  4.50 |       |
| Bun       |   2 |  3.00 |       |
| Tea       |   4 |  2.20 |       |
| **Total** |     |       |       |
<!-- calc
D = B * C
B5 = SUM(B:B)
D5 = SUM(D:D)
-->

<!-- chart x=Item y=Total title="Sales" -->
`;

const MERMAID = 'https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.esm.min.mjs';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLTextAreaElement>('input');
const output = $<HTMLTextAreaElement>('output');
const preview = $<HTMLDivElement>('preview');
const problems = $<HTMLUListElement>('problems');
const locale = $<HTMLInputElement>('locale');
const today = $<HTMLInputElement>('today');
const example = $<HTMLSelectElement>('example');
const status = $<HTMLSpanElement>('status');

type MermaidApi = { initialize(c: object): void; run(o: { nodes: Element[] }): Promise<void> };
let mermaid: Promise<MermaidApi> | null = null;

function loadMermaid(): Promise<MermaidApi> {
  mermaid ??= import(/* @vite-ignore */ MERMAID).then((m: { default: MermaidApi }) => {
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    m.default.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'default' });
    return m.default;
  });
  return mermaid;
}

function state(): PlaygroundState {
  return { markdown: input.value, locale: locale.value.trim(), today: today.value.trim() };
}

function showProblems(diagnostics: Diagnostic[]): void {
  problems.replaceChildren(
    ...diagnostics.map((d) => {
      const li = document.createElement('li');
      li.className = d.severity;
      li.textContent = `Line ${d.line}: ${d.message}`;
      return li;
    }),
  );
  problems.hidden = diagnostics.length === 0;
}

async function update(): Promise<void> {
  const s = state();
  const res = processMarkdown(s.markdown, {
    ...(s.locale ? { locale: s.locale } : {}),
    ...(s.today ? { today: s.today } : {}),
  });
  output.value = res.output;
  showProblems(res.diagnostics);
  const errors = res.diagnostics.filter((d) => d.severity === 'error').length;
  status.textContent = errors ? `${errors} error${errors > 1 ? 's' : ''}` : res.changed ? 'Recalculated' : 'Up to date';
  preview.innerHTML = renderPreview(res.output);
  const charts = [...preview.querySelectorAll('pre.mermaid')];
  if (charts.length) {
    try {
      await (await loadMermaid()).run({ nodes: charts });
    } catch {
      // The Mermaid source stays visible if the chart library cannot be loaded.
    }
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
function schedule(): void {
  clearTimeout(timer);
  timer = setTimeout(() => void update(), 250);
}

function load(s: PlaygroundState): void {
  input.value = s.markdown;
  locale.value = s.locale;
  today.value = s.today;
  void update();
}

{
  const option = document.createElement('option');
  option.value = '';
  option.textContent = 'Welcome';
  example.append(option);
}
for (const name of Object.keys(examples).sort()) {
  const option = document.createElement('option');
  option.value = name;
  option.textContent = name.replace(/\.md$/, '');
  example.append(option);
}

example.addEventListener('change', () => {
  const text = example.value ? examples[example.value] : WELCOME;
  if (text !== undefined) load({ markdown: text, locale: '', today: '' });
});
for (const el of [input, locale, today]) el.addEventListener('input', schedule);

$('apply').addEventListener('click', () => {
  input.value = output.value;
  void update();
});
$('share').addEventListener('click', async () => {
  history.replaceState(null, '', encodeState(state()));
  try {
    await navigator.clipboard.writeText(location.href);
    status.textContent = 'Link copied';
  } catch {
    status.textContent = 'Link is in the address bar';
  }
});
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(output.value);
    status.textContent = 'Output copied';
  } catch {
    output.select();
  }
});

const shared = decodeState(location.hash);
if (shared) load(shared);
else load({ markdown: WELCOME, locale: '', today: '' });
