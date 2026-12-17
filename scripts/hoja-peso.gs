/**
 * Script para la hoja «Gràfica pes TON» (pestaña «Registre Diari»).
 * Recibe el peso desde la app Rendimiento y lo escribe en la columna D
 * de la fila de ese día (fecha en la columna B). No toca nada más.
 *
 * Instalación (una vez): Extensiones → Apps Script → pegar esto → Implementar →
 * Nueva implementación → Aplicación web → Ejecutar como: Yo · Acceso: Cualquier usuario.
 */
const HOJA = 'Registre Diari';
const PRIMERA_FILA = 5;
const COL_FECHA = 2; // B
const COL_PESO = 4; // D

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const pesos = Array.isArray(d.pesos) ? d.pesos : [{ fecha: d.fecha, peso: d.peso }];
    const ss = SpreadsheetApp.getActive();
    const sh = ss.getSheetByName(HOJA);
    if (!sh) return out({ ok: false, error: 'No encuentro la pestaña ' + HOJA });
    const tz = ss.getSpreadsheetTimeZone();
    const n = sh.getLastRow() - PRIMERA_FILA + 1;
    const fechas = sh.getRange(PRIMERA_FILA, COL_FECHA, n, 1).getValues();
    const fila = {};
    fechas.forEach(function (r, i) {
      if (r[0] instanceof Date) fila[Utilities.formatDate(r[0], tz, 'yyyy-MM-dd')] = PRIMERA_FILA + i;
    });
    const hechos = [], faltan = [];
    pesos.forEach(function (p) {
      const kg = Number(p.peso);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.fecha) || !(kg >= 30 && kg <= 200)) return;
      if (fila[p.fecha]) {
        sh.getRange(fila[p.fecha], COL_PESO).setValue(kg);
        hechos.push(p.fecha);
      } else faltan.push(p.fecha);
    });
    const fechasValidas = Object.keys(fila).sort();
    return out({ ok: true, hechos: hechos, faltan: faltan, ultimoDia: fechasValidas[fechasValidas.length - 1] || null });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

function doGet() {
  return out({ ok: true, hoja: SpreadsheetApp.getActive().getName() });
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
