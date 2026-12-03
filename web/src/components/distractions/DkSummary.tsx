import { Fragment, useState } from 'react';
import { downloadBlob, downloadText } from '../../lib/browser';
import type { DkState } from '../../lib/distractions';
import {
  crutchNote,
  dkNoteFacts,
  dkReportFilename,
  dkReportHeaders,
  dkReportRows,
  toDkMarkdown,
  toDkPdf,
} from '../../lib/distractions-export';
import { Chevron } from '../Chevron';

export function DkSummary({ state }: { state: DkState }) {
  const rows = dkReportRows(state);
  const headers = dkReportHeaders(state);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Expanded rows, by speaker id (stable if speakers are reordered).
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const idOf = (index: number) => state.speakers[index - 1].id;
  const withNotes = rows.filter((r) => r.notes.trim()).map((r) => idOf(r.index));
  const allOpen = withNotes.length > 0 && withNotes.every((id) => open.has(id));
  const toggleRow = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const exportPdf = async () => {
    setBusy(true);
    setError(null);
    try {
      downloadBlob(await toDkPdf(state), dkReportFilename(state, 'pdf'));
    } catch (e) {
      setError(`PDF export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="summary" aria-label="Summary">
      <div className="row between wrap">
        <h2>Summary</h2>
        <div className="row">
          <button
            type="button"
            onClick={() => downloadText(toDkMarkdown(state), dkReportFilename(state, 'md'), 'text/markdown')}
          >
            Export Markdown
          </button>
          <button type="button" onClick={exportPdf} disabled={busy}>
            {busy ? 'Building PDF…' : 'Export PDF'}
          </button>
        </div>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <p className="muted dk-legend">{crutchNote(state)} (highlighted).</p>
      <div className="table-wrap">
        <table className="dk-table" data-testid="dk-summary-table">
          <thead>
            <tr>
              <th className="expand-col">
                <button
                  type="button"
                  className="expand"
                  disabled={withNotes.length === 0}
                  aria-label={allOpen ? 'Collapse all notes' : 'Expand all notes'}
                  title={allOpen ? 'Collapse all notes' : 'Expand all notes'}
                  onClick={() => setOpen(allOpen ? new Set() : new Set(withNotes))}
                >
                  <Chevron open={allOpen} />
                </button>
              </th>
              {headers.map((h, i) => (
                <th key={i} className={i === headers.length - 3 ? 'sep' : undefined}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={headers.length + 1} className="muted">
                  No speakers yet.
                </td>
              </tr>
            )}
            {rows.map((r) => {
              const id = idOf(r.index);
              const hasNotes = Boolean(r.notes.trim());
              const expanded = hasNotes && open.has(id);
              const label = `${expanded ? 'Hide' : 'Show'} notes for ${r.name}`;
              return (
                <Fragment key={id}>
                  <tr className={expanded ? 'expanded' : undefined}>
                    <td className="expand-col">
                      {hasNotes && (
                        <button
                          type="button"
                          className="expand"
                          aria-expanded={expanded}
                          aria-controls={expanded ? `dk-notes-${id}` : undefined}
                          aria-label={label}
                          title={label}
                          onClick={() => toggleRow(id)}
                        >
                          <Chevron open={expanded} />
                        </button>
                      )}
                    </td>
                    <td>{r.index}</td>
                    <td>{r.name}</td>
                    {r.counts.map((c, i) => (
                      <td
                        key={i}
                        className={`num${r.crutch[i] ? ' crutch' : ''}${c === 0 ? ' zero' : ''}`}
                        title={r.crutch[i] ? 'crutch word' : undefined}
                      >
                        {c}
                      </td>
                    ))}
                    <td className="num sep">
                      <strong>{r.total}</strong>
                    </td>
                    <td className={`num${r.wod > 0 ? ' wod-used' : ''}`}>{r.wod}</td>
                    <td>
                      {r.crutchWords.length > 0 ? (
                        <span className="crutch-chip">
                          crutch word{r.crutchWords.length === 1 ? '' : 's'}: {r.crutchWords.join(', ')}
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="row-notes" id={`dk-notes-${id}`}>
                      <td />
                      <td colSpan={headers.length} className="pre" data-testid="row-notes">
                        {r.notes.trim()}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.some((r) => r.notes.trim()) && (
        <div className="summary-notes">
          <h3>Notes &amp; interesting language</h3>
          {rows
            .filter((r) => r.notes.trim())
            .map((r) => (
              <div key={r.index}>
                <h4>
                  {r.index}. {r.name}
                  {dkNoteFacts(r).map((f) => (
                    <span key={f} className={f.startsWith('crutch') ? 'crutch-chip' : 'note-fact'}>
                      {f}
                    </span>
                  ))}
                </h4>
                <p className="pre">{r.notes}</p>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
