/** Markdown and PDF timer reports. Deterministic for a given session and `now`. */
import { LIMIT_KEYS, STATUS_LABEL, statusFor, type Status } from './limits';
import { elapsedSec, isRunning, presetLabel, type Session } from './session';
import { formatDuration } from './time';

export interface ReportRow {
  index: number;
  name: string;
  type: string;
  limits: string[];
  time: string;
  status: Status;
  notes: string;
}

export function reportRows(s: Session, now: number): ReportRow[] {
  return s.speakers.map((sp, i) => {
    const sec = elapsedSec(sp, now);
    return {
      index: i + 1,
      name: sp.name,
      type: presetLabel(s, sp),
      limits: LIMIT_KEYS.map((k) => formatDuration(sp.limits[k])),
      time: formatDuration(sec) + (isRunning(sp) ? ' (running)' : ''),
      status: statusFor(sp.limits, sec, sp.segments.length > 0),
      notes: sp.notes,
    };
  });
}

export const REPORT_HEADERS = ['#', 'Speaker', 'Type', 'Time', 'Status', 'Green', 'Yellow', 'Red', 'END'];
/** Index of the first limit column; a divider is drawn before it in the UI and PDF. */
export const LIMITS_COL = 5;
const STATUS_COL = 4;

const oneLine = (t: string) => t.replace(/\r?\n/g, ' ');
const cell = (t: string) => oneLine(t).replace(/\|/g, '\\|');

/** "1. Jane — 6:12 · On time": the Notes heading, so each person's time sits next to their notes. */
export function noteHeading(r: ReportRow): string {
  return `${r.index}. ${oneLine(r.name)} — ${r.time} · ${STATUS_LABEL[r.status]}`;
}

export function reportTitle(s: Session): string {
  return s.meeting.title.trim() ? `Timer report: ${s.meeting.title.trim()}` : 'Timer report';
}

export function reportFilename(s: Session, ext: 'md' | 'pdf' | 'yaml'): string {
  return `toastmasters-timer_${s.meeting.date}.${ext}`;
}

export function toMarkdown(s: Session, now: number): string {
  const rows = reportRows(s, now);
  const out: string[] = [`# ${reportTitle(s)}`, '', `**Date:** ${s.meeting.date}`, ''];
  out.push(`| ${REPORT_HEADERS.join(' | ')} |`, `|${REPORT_HEADERS.map(() => '---').join('|')}|`);
  for (const r of rows) {
    const cells = [String(r.index), r.name, r.type, r.time, STATUS_LABEL[r.status], ...r.limits];
    out.push(`| ${cells.map(cell).join(' | ')} |`);
  }
  out.push('', '## Notes');
  for (const r of rows) {
    out.push('', `### ${noteHeading(r)}`, '', r.notes.trim() ? r.notes.trim() : '_No notes._');
  }
  return out.join('\n') + '\n';
}

/** RGB fill per status for the PDF status cell. */
const STATUS_FILL: Record<Status, [number, number, number]> = {
  'not-started': [230, 230, 230],
  under: [200, 220, 245],
  'on-time': [190, 235, 195],
  over: [250, 225, 150],
  'past-end': [245, 170, 170],
};

export async function toPdf(s: Session, now: number): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const rows = reportRows(s, now);
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const margin = 48;
  const width = doc.internal.pageSize.getWidth() - margin * 2;

  doc.setFont('helvetica', 'bold').setFontSize(18).text(reportTitle(s), margin, margin + 6);
  doc.setFont('helvetica', 'normal').setFontSize(11).text(`Date: ${s.meeting.date}`, margin, margin + 26);

  autoTable(doc, {
    startY: margin + 40,
    margin: { left: margin, right: margin },
    head: [REPORT_HEADERS],
    body: rows.map((r) => [String(r.index), oneLine(r.name), r.type, r.time, STATUS_LABEL[r.status], ...r.limits]),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [60, 60, 60] },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === STATUS_COL) {
        data.cell.styles.fillColor = STATUS_FILL[rows[data.row.index].status];
      }
    },
    didDrawCell: (data) => {
      // Heavy divider between the results and the green/yellow/red/END limits.
      if (data.column.index === LIMITS_COL) {
        doc.setDrawColor(40, 40, 40).setLineWidth(2);
        doc.line(data.cell.x, data.cell.y, data.cell.x, data.cell.y + data.cell.height);
      }
    },
  });

  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 28;
  const pageBottom = doc.internal.pageSize.getHeight() - margin;
  const ensure = (h: number) => {
    if (y + h > pageBottom) {
      doc.addPage();
      y = margin;
    }
  };

  ensure(24);
  doc.setFont('helvetica', 'bold').setFontSize(14).text('Notes', margin, y);
  y += 22;
  for (const r of rows) {
    ensure(36);
    doc.setFont('helvetica', 'bold').setFontSize(11).text(noteHeading(r), margin, y);
    y += 16;
    doc.setFont('helvetica', 'normal').setFontSize(10);
    const lines: string[] = doc.splitTextToSize(r.notes.trim() || 'No notes.', width);
    for (const line of lines) {
      ensure(14);
      doc.text(line, margin, y);
      y += 14;
    }
    y += 10;
  }

  return doc.output('blob');
}
