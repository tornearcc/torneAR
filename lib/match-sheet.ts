// El archivo ya armado y no 'pdf-lib' a secas: la otra entrada usa `tslib`, que
// Metro resuelve mal y rompe la app al abrir (lo vimos en web el 12/12/2026).
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib/dist/pdf-lib.min.js';
import type { PDFFont, PDFPage } from 'pdf-lib';
import type { MatchSheet } from '@/lib/schemas/tournament';

/**
 * Planilla de partido para imprimir: una hoja A4 apaisada por partido, con el
 * formato que usa La Mano de D10S (N°, Jugador, DNI, Goles, A, R; Cancha e
 * Inscripción por equipo). Se arma en el teléfono con `pdf-lib`, que es JS puro:
 * no suma un módulo nativo, así que sale por OTA.
 */

const MIN_ROWS = 10;
/** Renglones vacíos al final, para anotar a mano a quien no esté cargado. */
const SPARE_ROWS = 2;

export interface SheetRow {
  shirt: string;
  name: string;
  document: string;
  suspended: boolean;
}

export interface SheetModel {
  title: string;
  subtitle: string;
  round: string;
  place: string;
  teams: { name: string; rows: SheetRow[] }[];
}

/** Las letras estándar del PDF son WinAnsi: tienen tildes y eñes, pero no emojis ni otros alfabetos. */
export function pdfSafeText(text: string): string {
  return Array.from(text)
    .map((ch) => {
      if (/[\x20-\x7E\xA1-\xFF–—‘’“”•…€]/.test(ch)) return ch;
      const base = ch.normalize('NFD')[0];
      if (/[\x20-\x7E]/.test(base)) return base;
      return /\s/.test(ch) ? ' ' : '';
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

function roundLine(s: MatchSheet): string {
  if (s.stage_kind === 'LLAVE') return s.round_name.toUpperCase();
  const round = `FECHA ${s.round_number}`;
  if (!s.group_a || !s.group_b) return round;
  return `${round} - ${s.group_a === s.group_b ? `Grupo ${s.group_a}` : 'Interzonal'}`;
}

function whenText(iso: string | null): string {
  if (!iso) return 'Hora ________';
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getDate()}/${d.getMonth() + 1} ${two(d.getHours())}:${two(d.getMinutes())} h`;
}

export function matchSheetModel(s: MatchSheet): SheetModel {
  const count = Math.max(MIN_ROWS, ...s.teams.map((t) => t.players.length)) + SPARE_ROWS;
  return {
    title: s.tournament_name,
    subtitle: `Categoría ${s.division_name}`,
    round: roundLine(s),
    place: [s.venue_name, 'Cancha ____', 'Partido ____', whenText(s.scheduled_at)].filter(Boolean).join('  -  '),
    teams: s.teams.map((t) => ({
      name: t.name,
      rows: Array.from({ length: count }, (_, i) => {
        const p = t.players[i];
        return {
          shirt: p?.shirt_number?.toString() ?? '',
          name: p?.name ?? '',
          document: p?.document ?? '',
          suspended: p?.suspended ?? false,
        };
      }),
    })),
  };
}

const slug = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function sheetFileName(sheets: MatchSheet[]): string {
  const first = sheets[0];
  if (!first) return 'planilla.pdf';
  if (sheets.length > 1) return `planillas-${slug(first.round_name) || 'fecha'}.pdf`;
  return `planilla-${first.teams.map((t) => slug(t.name) || 'equipo').join('-vs-')}.pdf`;
}

// ── Dibujo ──────────────────────────────────────────────────────────────
const PAGE: [number, number] = [841.89, 595.28];
const MARGIN_X = 36;
const MARGIN_Y = 26;
const GAP = 14;
const BLACK = rgb(0, 0, 0);
const GRAY = rgb(0.35, 0.35, 0.35);
const WHITE = rgb(1, 1, 1);

interface Pen {
  page: PDFPage;
  regular: PDFFont;
  bold: PDFFont;
}

/** Achica la letra hasta que entre; si ni con la mínima entra, corta con «…». */
function fit(text: string, font: PDFFont, size: number, width: number, minSize = 6): { text: string; size: number } {
  const clean = pdfSafeText(text);
  let s = size;
  while (s > minSize && font.widthOfTextAtSize(clean, s) > width) s -= 0.5;
  if (font.widthOfTextAtSize(clean, s) <= width) return { text: clean, size: s };
  let cut = clean;
  while (cut.length > 1 && font.widthOfTextAtSize(`${cut}…`, s) > width) cut = cut.slice(0, -1);
  return { text: `${cut.trimEnd()}…`, size: s };
}

/** Escribe dentro de una caja (x, y = esquina de arriba a la izquierda), centrado en alto. */
function textIn(
  pen: Pen,
  text: string,
  box: { x: number; top: number; w: number; h: number },
  opts: { size: number; bold?: boolean; center?: boolean; color?: ReturnType<typeof rgb>; pad?: number }
) {
  if (!text) return;
  const font = opts.bold ? pen.bold : pen.regular;
  const pad = opts.pad ?? 4;
  const f = fit(text, font, opts.size, box.w - pad * 2);
  const x = opts.center ? box.x + (box.w - font.widthOfTextAtSize(f.text, f.size)) / 2 : box.x + pad;
  pen.page.drawText(f.text, { x, y: box.top - box.h / 2 - f.size * 0.35, size: f.size, font, color: opts.color ?? BLACK });
}

function rect(pen: Pen, x: number, top: number, w: number, h: number, opts: { fill?: boolean; width?: number } = {}) {
  pen.page.drawRectangle({
    x,
    y: top - h,
    width: w,
    height: h,
    borderColor: BLACK,
    borderWidth: opts.width ?? 1,
    color: opts.fill ? BLACK : undefined,
  });
}

function drawTeam(pen: Pen, team: SheetModel['teams'][number], x: number, top: number, w: number, bottom: number) {
  textIn(pen, team.name, { x, top, w, h: 18 }, { size: 12, bold: true, color: GRAY });
  const fixed = { shirt: 28, document: 70, goals: 56, card: 24 };
  const cols = [
    { label: 'N°', w: fixed.shirt },
    { label: 'Jugador', w: w - fixed.shirt - fixed.document - fixed.goals - fixed.card * 2 },
    { label: 'DNI', w: fixed.document },
    { label: 'Goles', w: fixed.goals },
    { label: 'A', w: fixed.card },
    { label: 'R', w: fixed.card },
  ];
  const headTop = top - 20;
  const headH = 18;
  const footH = 28;
  const rowsTop = headTop - headH;
  const rowH = Math.min(24, (rowsTop - bottom - footH - 6) / team.rows.length);
  const size = Math.min(11, rowH * 0.62);

  rect(pen, x, headTop, w, headH, { fill: true });
  let cx = x;
  for (const c of cols) {
    textIn(pen, c.label, { x: cx, top: headTop, w: c.w, h: headH }, { size: 10, bold: true, center: true, color: WHITE, pad: 1 });
    cx += c.w;
  }
  team.rows.forEach((row, i) => {
    const rowTop = rowsTop - i * rowH;
    const values = [row.shirt, row.name, row.document, row.suspended ? 'SUSPENDIDO' : '', '', ''];
    cx = x;
    cols.forEach((c, j) => {
      rect(pen, cx, rowTop, c.w, rowH, { width: 0.9 });
      textIn(pen, values[j], { x: cx, top: rowTop, w: c.w, h: rowH }, { size, center: j !== 1, bold: j === 3, pad: j === 1 ? 4 : 2 });
      cx += c.w;
    });
  });

  const footTop = rowsTop - rowH * team.rows.length - 6;
  const footW = (w - GAP) / 2;
  ['Cancha:', 'Inscripción:'].forEach((label, i) => {
    const fx = x + i * (footW + GAP);
    rect(pen, fx, footTop, footW, footH, { width: 1.3 });
    textIn(pen, label, { x: fx, top: footTop, w: footW, h: footH }, { size: 10, bold: true, pad: 7 });
  });
}

function drawSheet(pen: Pen, model: SheetModel) {
  const [pageW, pageH] = PAGE;
  const w = pageW - MARGIN_X * 2;
  let top = pageH - MARGIN_Y;
  const line = (text: string, h: number, size: number, bold: boolean, color = BLACK) => {
    textIn(pen, text, { x: MARGIN_X, top, w, h }, { size, bold, color, pad: 0 });
    top -= h;
  };
  line(model.title, 20, 15, true, GRAY);
  line(model.subtitle, 14, 10, true);
  line(model.round, 19, 13, true, GRAY);
  line(model.place, 15, 10, true);

  // Marcador: equipo, casillero, guion, casillero, equipo.
  top -= 7;
  const h = 42;
  const box = 36;
  rect(pen, MARGIN_X, top, w, h, { width: 1.4 });
  const mid = pageW / 2;
  const boxTop = top - (h - box) / 2;
  rect(pen, mid - 12 - box, boxTop, box, box, { width: 1.4 });
  rect(pen, mid + 12, boxTop, box, box, { width: 1.4 });
  textIn(pen, '-', { x: mid - 12, top, w: 24, h }, { size: 14, bold: true, center: true });
  const nameW = w / 2 - box - 12;
  textIn(pen, model.teams[0]?.name ?? '', { x: MARGIN_X, top, w: nameW, h }, { size: 14, bold: true, center: true });
  textIn(pen, model.teams[1]?.name ?? '', { x: mid + 12 + box, top, w: nameW, h }, { size: 14, bold: true, center: true });
  top -= h + 6;

  const teamW = (w - GAP) / 2;
  model.teams.forEach((t, i) => drawTeam(pen, t, MARGIN_X + i * (teamW + GAP), top, teamW, MARGIN_Y));
}

export async function buildMatchSheetsPdf(sheets: MatchSheet[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const s of sheets) drawSheet({ page: doc.addPage(PAGE), regular, bold }, matchSheetModel(s));
  return doc.save();
}
