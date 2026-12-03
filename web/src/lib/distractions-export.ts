/** Markdown and PDF Distractions Keeper reports. Deterministic for a given state. */
import { countOf, crutchWords, isCrutch, totalFillers, type DkState } from './distractions';

export interface DkReportRow {
  index: number;
  name: string;
  /** One count per filler word, in list order. */
  counts: number[];
  /** Whether each count is a crutch word. */
  crutch: boolean[];
  total: number;
  wod: number;
  crutchWords: string[];
  notes: string;
}

export function dkReportRows(s: DkState): DkReportRow[] {
  return s.speakers.map((sp, i) => {
    const counts = s.words.map((w) => countOf(sp, w.id));
    return {
      index: i + 1,
      name: sp.name,
      counts,
      crutch: counts.map((c) => isCrutch(s, c)),
      total: totalFillers(s, sp),
      wod: sp.wod,
      crutchWords: crutchWords(s, sp).map((w) => w.text),
      notes: sp.notes,
    };
  });
}

export function dkReportHeaders(s: DkState): string[] {
  return ['#', 'Speaker', ...s.words.map((w) => w.text), 'Total', 'Word of the Day', 'Crutch words'];
}

const oneLine = (t: string) => t.replace(/\r?\n/g, ' ');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The parts shown next to a speaker's name above their notes: totals, crutch words, Word of the Day. */
export function dkNoteFacts(r: DkReportRow): string[] {
  return [
    plural(r.total, 'filler'),
    ...(r.crutchWords.length ? [`${r.crutchWords.length === 1 ? 'crutch word' : 'crutch words'}: ${r.crutchWords.join(', ')}`] : []),
    `Word of the Day ×${r.wod}`,
  ];
}

/** "1. Ann — 7 fillers · crutch word: um · Word of the Day ×1" */
export function dkNoteHeading(r: DkReportRow): string {
  return `${r.index}. ${oneLine(r.name)} — ${dkNoteFacts(r).join(' · ')}`;
}

/** Index of the first filler-word column. */
export const FIRST_WORD_COL = 2;

const cell = (t: string) => oneLine(t).replace(/\|/g, '\\|');

export function dkReportTitle(s: DkState): string {
  const t = s.meeting.title.trim();
  return t ? `Distractions Keeper report: ${t}` : 'Distractions Keeper report';
}

export function dkReportFilename(s: DkState, ext: 'md' | 'pdf'): string {
  return `distractions-keeper_${s.meeting.date}.${ext}`;
}

/** "ebullient: cheerful and full of energy", or null when no word is set. */
export function wodLine(s: DkState): string | null {
  const word = s.wordOfTheDay.word.trim();
  if (!word) return null;
  const meaning = s.wordOfTheDay.meaning.trim();
  return meaning ? `${word}: ${meaning}` : word;
}

export function crutchNote(s: DkState): string {
  return `A crutch word is a filler word one speaker used ${s.crutchThreshold} or more times`;
}

export function toDkMarkdown(s: DkState): string {
  const rows = dkReportRows(s);
  const headers = dkReportHeaders(s);
  const out: string[] = [`# ${dkReportTitle(s)}`, '', `**Date:** ${s.meeting.date}`, ''];
  const wod = wodLine(s);
  out.push(`**Word of the Day:** ${wod ? oneLine(wod) : '_not set_'}`, '');
  const example = s.wordOfTheDay.example.trim();
  if (wod && example) out.push(`_Example:_ ${oneLine(example)}`, '');
  out.push(`${crutchNote(s).replace('A crutch word', 'A **crutch word**')} (shown in bold).`, '');
  out.push(`| ${headers.map(cell).join(' | ')} |`, `|${headers.map(() => '---').join('|')}|`);
  for (const r of rows) {
    const cells = [
      String(r.index),
      cell(r.name),
      ...r.counts.map((c, i) => (r.crutch[i] ? `**${c}**` : String(c))),
      String(r.total),
      String(r.wod),
      r.crutchWords.length ? r.crutchWords.map(cell).join(', ') : '—',
    ];
    out.push(`| ${cells.join(' | ')} |`);
  }
  out.push('', '## Notes & interesting language');
  const withNotes = rows.filter((r) => r.notes.trim());
  if (withNotes.length === 0) out.push('', '_No notes._');
  for (const r of withNotes) out.push('', `### ${dkNoteHeading(r)}`, '', r.notes.trim());
  return out.join('\n') + '\n';
}

const CRUTCH_FILL: [number, number, number] = [250, 190, 160];
const WOD_FILL: [number, number, number] = [190, 235, 195];

export async function toDkPdf(s: DkState): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const rows = dkReportRows(s);
  const headers = dkReportHeaders(s);
  const wodCol = FIRST_WORD_COL + s.words.length + 1;
  // Landscape: one column per filler word.
  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'landscape' });
  const margin = 40;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  let y = margin + 6;

  doc.setFont('helvetica', 'bold').setFontSize(18).text(dkReportTitle(s), margin, y);
  y += 20;
  doc.setFont('helvetica', 'normal').setFontSize(11).text(`Date: ${s.meeting.date}`, margin, y);
  y += 16;
  const wod = wodLine(s);
  const intro = [`Word of the Day: ${wod ? oneLine(wod) : 'not set'}`];
  const example = s.wordOfTheDay.example.trim();
  if (wod && example) intro.push(`Example: ${oneLine(example)}`);
  intro.push(`${crutchNote(s)} (highlighted).`);
  for (const line of intro.flatMap((t) => doc.splitTextToSize(t, width) as string[])) {
    doc.text(line, margin, y);
    y += 14;
  }

  autoTable(doc, {
    startY: y + 6,
    margin: { left: margin, right: margin },
    head: [headers.map(oneLine)],
    body: rows.map((r) => [
      String(r.index),
      oneLine(r.name),
      ...r.counts.map(String),
      String(r.total),
      String(r.wod),
      r.crutchWords.map(oneLine).join(', ') || '-',
    ]),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [60, 60, 60] },
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const r = rows[data.row.index];
      const w = data.column.index - FIRST_WORD_COL;
      if (w >= 0 && w < r.counts.length && r.crutch[w]) {
        data.cell.styles.fillColor = CRUTCH_FILL;
        data.cell.styles.fontStyle = 'bold';
      }
      if (data.column.index === wodCol && r.wod > 0) data.cell.styles.fillColor = WOD_FILL;
    },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 28;
  const pageBottom = doc.internal.pageSize.getHeight() - margin;
  const ensure = (h: number) => {
    if (y + h > pageBottom) {
      doc.addPage();
      y = margin;
    }
  };

  ensure(24);
  doc.setFont('helvetica', 'bold').setFontSize(14).text('Notes & interesting language', margin, y);
  y += 22;
  const withNotes = rows.filter((r) => r.notes.trim());
  if (withNotes.length === 0) {
    doc.setFont('helvetica', 'normal').setFontSize(10).text('No notes.', margin, y);
  }
  for (const r of withNotes) {
    ensure(36);
    doc.setFont('helvetica', 'bold').setFontSize(11).text(dkNoteHeading(r), margin, y);
    y += 16;
    doc.setFont('helvetica', 'normal').setFontSize(10);
    for (const line of doc.splitTextToSize(r.notes.trim(), width) as string[]) {
      ensure(14);
      doc.text(line, margin, y);
      y += 14;
    }
    y += 10;
  }

  return doc.output('blob');
}
