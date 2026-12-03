import { Fragment, useState } from 'react';
import { downloadBlob, downloadText } from '../lib/browser';
import { LIMITS_COL, REPORT_HEADERS, reportFilename, reportRows, toMarkdown, toPdf } from '../lib/export';
import { STATUS_LABEL } from '../lib/limits';
import type { Session } from '../lib/session';

function Chevron({ open }: { open: boolean }) {
  return (
    <svg className={`caret${open ? ' open' : ''}`} viewBox="0 0 16 16" width="16" height="16" aria-hidden>
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Summary({ session, now }: { session: Session; now: number }) {
  const rows = reportRows(session, now);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Expanded rows, by speaker id (stable if speakers are reordered).
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const idOf = (index: number) => session.speakers[index - 1].id;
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
      downloadBlob(await toPdf(session, Date.now()), reportFilename(session, 'pdf'));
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
            onClick={() =>
              downloadText(toMarkdown(session, Date.now()), reportFilename(session, 'md'), 'text/markdown')
            }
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
      <div className="table-wrap">
        <table>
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
              {REPORT_HEADERS.map((h, i) => (
                <th key={h} className={i === LIMITS_COL ? 'sep' : undefined}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={REPORT_HEADERS.length + 1} className="muted">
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
                          aria-controls={expanded ? `notes-${id}` : undefined}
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
                    <td>{r.type}</td>
                    <td className="num">{r.time}</td>
                    <td>
                      <span className={`status status-${r.status}`}>{STATUS_LABEL[r.status]}</span>
                    </td>
                    {r.limits.map((l, i) => (
                      <td key={i} className={i === 0 ? 'num sep' : 'num'}>
                        {l}
                      </td>
                    ))}
                  </tr>
                  {expanded && (
                    <tr className="row-notes" id={`notes-${id}`}>
                      <td />
                      <td colSpan={REPORT_HEADERS.length} className="pre" data-testid="row-notes">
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
          <h3>Notes</h3>
          {rows
            .filter((r) => r.notes.trim())
            .map((r) => (
              <div key={r.index}>
                <h4>
                  {r.index}. {r.name}
                  <span className="note-time num" data-testid="note-time">
                    {r.time}
                  </span>
                  <span className={`status status-${r.status}`}>{STATUS_LABEL[r.status]}</span>
                </h4>
                <p className="pre">{r.notes}</p>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
