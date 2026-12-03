import { useState } from 'react';
import { downloadBlob, downloadText } from '../lib/browser';
import { LIMITS_COL, REPORT_HEADERS, reportFilename, reportRows, toMarkdown, toPdf } from '../lib/export';
import { STATUS_LABEL } from '../lib/limits';
import type { Session } from '../lib/session';

export function Summary({ session, now }: { session: Session; now: number }) {
  const rows = reportRows(session, now);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
            onClick={() => downloadText(toMarkdown(session, Date.now()), reportFilename(session, 'md'), 'text/markdown')}
          >
            Export Markdown
          </button>
          <button type="button" onClick={exportPdf} disabled={busy}>
            {busy ? 'Building PDF…' : 'Export PDF'}
          </button>
        </div>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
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
                <td colSpan={REPORT_HEADERS.length} className="muted">
                  No speakers yet.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.index}>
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
            ))}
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
                  <span className="note-time num" data-testid="note-time">{r.time}</span>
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
