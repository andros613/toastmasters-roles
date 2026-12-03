import { useState } from 'react';
import { downloadBlob, downloadText } from '../../lib/browser';
import type { DkState } from '../../lib/distractions';
import { crutchNote, dkReportFilename, dkReportHeaders, dkReportRows, toDkMarkdown, toDkPdf } from '../../lib/distractions-export';

export function DkSummary({ state }: { state: DkState }) {
  const rows = dkReportRows(state);
  const headers = dkReportHeaders(state);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          <button type="button" onClick={() => downloadText(toDkMarkdown(state), dkReportFilename(state, 'md'), 'text/markdown')}>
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
                <td colSpan={headers.length} className="muted">
                  No speakers yet.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.index}>
                <td>{r.index}</td>
                <td>{r.name}</td>
                {r.counts.map((c, i) => (
                  <td key={i} className={`num${r.crutch[i] ? ' crutch' : ''}${c === 0 ? ' zero' : ''}`} title={r.crutch[i] ? 'crutch word' : undefined}>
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
            ))}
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
                </h4>
                <p className="pre">{r.notes}</p>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
