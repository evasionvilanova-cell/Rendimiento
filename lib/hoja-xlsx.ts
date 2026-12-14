import { readFile } from 'fs/promises';
import path from 'path';
import ExcelJS from 'exceljs';
import type { HojaWeek } from './hoja';

// Rellena el Excel original del entrenador (templates/hoja_de_control.xlsx), sin tocar su formato ni sus fórmulas.
// Filas de lunes a domingo: 12, 14, 16, 18, 20, 22, 24.
const ROWS = [12, 14, 16, 18, 20, 22, 24];

export async function buildXlsx(week: HojaWeek): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const file = await readFile(path.join(process.cwd(), 'templates', 'hoja_de_control.xlsx'));
  await wb.xlsx.load(file as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];

  ws.getCell('E6').value = week.temporada;
  ws.getCell('M6').value = week.mes;
  ws.getCell('V6').value = week.semana;
  ws.getCell('E8').value = Number(week.monday.slice(8, 10));
  ws.getCell('I8').value = Number(week.sunday.slice(8, 10));

  week.rows.forEach((r, i) => {
    const row = ROWS[i];
    const set = (col: string, v: number | string | null) => {
      ws.getCell(`${col}${row}`).value = v === null || v === '' ? null : v;
    };
    set('B', r.fc);
    set('D', r.peso);
    set('G', r.secs ? r.secs / 86400 : null); // Excel guarda el tiempo como fracción de día
    set('J', r.km);
    set('M', r.fcMax);
    set('P', r.fcMed);
    set('S', r.wm);
    set('V', r.tss);
    set('Y', r.obs);
    // Estilos nuevos para cada celda: en el Excel original varias celdas comparten estilo
    const t = ws.getCell(`G${row}`);
    t.style = { ...t.style, numFmt: 'h:mm' };
    const obs = ws.getCell(`Y${row}`);
    obs.style = { ...obs.style, alignment: { ...(obs.style.alignment || {}), wrapText: true, vertical: 'middle', horizontal: 'left' } };
  });

  // Quita los resultados viejos (#DIV/0!) de las medias y totales para que se recalculen
  for (const r of [26, 27, 28]) {
    ws.getRow(r).eachCell((c) => {
      const f = (c.value as { formula?: string } | null)?.formula;
      if (f) c.value = { formula: f } as ExcelJS.CellFormulaValue;
    });
  }

  // Que Excel recalcule las medias y totales al abrirlo
  wb.calcProperties = { ...(wb.calcProperties || {}), fullCalcOnLoad: true };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function xlsxName(week: HojaWeek) {
  return `Hoja de control ${week.monday.slice(8, 10)}-${week.sunday.slice(8, 10)} ${week.mes} ${week.monday.slice(0, 4)}.xlsx`;
}
