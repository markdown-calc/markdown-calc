/**
 * Formula grid in the editor's source mode: row numbers before table lines and column letters in
 * the header cells, as CodeMirror widgets. Live Preview renders tables as widgets of its own, so
 * the grid is shown there only in the reading view.
 */
import { type EditorState, RangeSetBuilder, type StateField } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view';
import { editorLivePreviewField } from 'obsidian';
import { analyze, type MarkdownCalcSettings, type SourceLabel, sourceGrid } from './logic.ts';

// obsidian.d.ts resolves @codemirror/state through its CommonJS types, so the field's type is
// nominally different from the one imported here.
const livePreview = (state: EditorState): boolean =>
  state.field(editorLivePreviewField as unknown as StateField<boolean>, false) ?? false;

class LabelWidget extends WidgetType {
  private readonly label: SourceLabel;

  constructor(label: SourceLabel) {
    super();
    this.label = label;
  }

  override eq(other: LabelWidget): boolean {
    return (
      other.label.text === this.label.text &&
      other.label.kind === this.label.kind &&
      other.label.summary === this.label.summary
    );
  }

  toDOM(): HTMLElement {
    const el = document.createElement('span');
    el.className = `markdown-calc-grid-label markdown-calc-grid-${this.label.kind}${this.label.summary ? ' markdown-calc-grid-summary' : ''}`;
    el.textContent = this.label.text;
    el.setAttribute('aria-hidden', 'true');
    return el;
  }

  override ignoreEvent(): boolean {
    return false;
  }
}

export function editorGrid(settings: () => MarkdownCalcSettings) {
  const build = (view: EditorView): DecorationSet => {
    const builder = new RangeSetBuilder<Decoration>();
    const s = settings();
    if (!s.grid || livePreview(view.state)) return builder.finish();
    const text = view.state.doc.toString();
    for (const label of sourceGrid(analyze(text, s), text)) {
      if (label.line >= view.state.doc.lines) continue;
      const line = view.state.doc.line(label.line + 1);
      const pos = Math.min(line.from + label.character, line.to);
      builder.add(pos, pos, Decoration.widget({ widget: new LabelWidget(label), side: -1 }));
    }
    return builder.finish();
  };

  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view);
      }
      update(update: ViewUpdate): void {
        const modeChanged = livePreview(update.startState) !== livePreview(update.state);
        if (update.docChanged || modeChanged) this.decorations = build(update.view);
      }
    },
    { decorations: (v) => v.decorations },
  );
}
