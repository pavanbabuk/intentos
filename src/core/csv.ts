export interface CsvRow {
  id: string;
  segment: string;
  units: number;
  pricePerUnit: number;
  cogsPerUnit: number;
  supportPerUnit: number;
}

export interface ParsedGenericCsv {
  headers: string[];
  rows: CsvRow[];
  rawRowCount: number;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function toNumber(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const cleaned = raw.replace(/[$,%\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

export function parseCsvToRows(text: string): ParsedGenericCsv {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return { headers: [], rows: [], rawRowCount: 0 };
  }
  const headers = splitCsvLine(lines[0]);
  const lower = headers.map((h) => h.toLowerCase());

  const idxName = lower.findIndex((h) => /segment|name|tier|item|product|label/.test(h));
  const idxUnits = lower.findIndex((h) => /unit|qty|count|volume|seat|customer|users/.test(h));
  const idxPrice = lower.findIndex((h) => /price|arpu|rev|rate|mrr|acv/.test(h));
  const idxCogs = lower.findIndex((h) => /cogs|cost|hosting|compute|direct/.test(h));
  const idxSupport = lower.findIndex((h) => /support|cac|opex|service|overhead/.test(h));

  const rows: CsvRow[] = lines.slice(1, 25).map((line, i) => {
    const cols = splitCsvLine(line);
    const segment = cols[idxName >= 0 ? idxName : 0] || `Row ${i + 1}`;
    const units = Math.max(1, toNumber(cols[idxUnits >= 0 ? idxUnits : 1], 100));
    const pricePerUnit = Math.max(0, toNumber(cols[idxPrice >= 0 ? idxPrice : 2], 49));
    const cogsPerUnit = Math.max(0, toNumber(cols[idxCogs >= 0 ? idxCogs : 3], 18));
    const supportPerUnit = Math.max(0, toNumber(cols[idxSupport >= 0 ? idxSupport : 4], 8));
    return {
      id: `row-${Date.now()}-${i}`,
      segment,
      units,
      pricePerUnit,
      cogsPerUnit,
      supportPerUnit,
    };
  });

  return { headers, rows, rawRowCount: lines.length - 1 };
}

export function serializeRowsToCsv(rows: CsvRow[]): string {
  const header = 'Segment,Units,PricePerUnit,COGSPerUnit,SupportPerUnit';
  const body = rows.map((r) => {
    const seg = r.segment.includes(',') ? `"${r.segment.replace(/"/g, '""')}"` : r.segment;
    return [seg, r.units, r.pricePerUnit, r.cogsPerUnit, r.supportPerUnit].join(',');
  });
  return [header, ...body].join('\n');
}
