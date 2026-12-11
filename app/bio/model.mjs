export const MAX_IMPORT_ROWS = 100;
export const MAX_ORIGINAL_BYTES = 10 * 1024 * 1024;

export function unitKey(unit) {
  return unit.trim().toLowerCase().replace(/\s/g, '').replace(/[µμ]/g, 'u');
}

export function parseLabCSV(text) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  let closed = false;
  const csv = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
  for (let i = 0; i < csv.length; i++) {
    const character = csv[i];
    if (quoted) {
      if (character === '"' && csv[i + 1] === '"') { value += '"'; i++; }
      else if (character === '"') { quoted = false; closed = true; }
      else value += character;
    } else if (character === ',' || character === '\n') {
      row.push(value);
      value = '';
      closed = false;
      if (character === '\n') {
        if (row.some(cell => cell.trim())) rows.push(row);
        if (rows.length > MAX_IMPORT_ROWS + 1) throw new Error('Import up to 100 results per CSV.');
        row = [];
      }
    } else if (character === '"' && !value && !closed) {
      quoted = true;
    } else if (closed || character === '"') {
      throw new Error('Check the CSV quoting.');
    } else value += character;
  }
  if (quoted) throw new Error('A CSV quote is unclosed.');
  const headers = rows.shift()?.map(header => header.trim().toLowerCase()) ?? [];
  if (!['name', 'value', 'unit', 'collected_on'].every(header => headers.includes(header)) ||
      new Set(headers).size !== headers.length || !rows.length) {
    throw new Error('Use unique name,value,unit,collected_on headers and include at least one result.');
  }
  return rows.map((cells, index) => {
    if (cells.length !== headers.length) throw new Error(`CSV row ${index + 2} has the wrong number of columns.`);
    const fields = Object.fromEntries(headers.map((header, col) => [header, cells[col].trim()]));
    return {
      raw_name: fields.name, raw_value: fields.value, raw_unit: fields.unit, date: fields.collected_on,
      reference_low: fields.reference_low ?? '', reference_high: fields.reference_high ?? '',
    };
  });
}

export function findMarker(name, registry) {
  const key = name.trim().toLowerCase();
  return registry.find(marker => marker.code === key) ?? registry.find(marker =>
    marker.name.toLowerCase() === key || marker.aliases.includes(key));
}

export function reviewResult(row, registry, conversions) {
  const marker = findMarker(row.raw_name, registry);
  if (!marker) throw new Error('Choose a biomarker from the registry.');
  const unit = unitKey(row.raw_unit);
  const factor = unit === unitKey(marker.canonical_unit) ? 1 : conversions.find(item =>
    item.biomarker_code === marker.code && item.input_unit === unit)?.factor;
  if (!factor) throw new Error(`Use ${marker.canonical_unit} or a supported source unit for ${marker.name}.`);
  const numeric = (value, label, nullable = false) => {
    if (nullable && value.trim() === '') return null;
    if (!/^[+-]?(?:\d+(?:\.\d{1,8})?|\.\d{1,8})$/.test(value) || Math.abs(Number(value)) > 1e9) {
      throw new Error(`Enter a valid numeric ${label}.`);
    }
    return Number(value);
  };
  const value = numeric(row.raw_value.trim(), 'result');
  const low = numeric(row.reference_low.trim(), 'lower reference limit', true);
  const high = numeric(row.reference_high.trim(), 'upper reference limit', true);
  if (low !== null && high !== null && low > high) throw new Error('Check the reference limit order.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) throw new Error('Use a collection date in YYYY-MM-DD format.');
  const time = new Date(row.date);
  if (Number.isNaN(time.getTime()) || time.toISOString().slice(0, 10) !== row.date || time > new Date(Date.now() + 86400000)) {
    throw new Error('Enter a valid collection date.');
  }
  return {
    marker, normalized: Number((value * Number(factor)).toFixed(4)), observed_at: time.toISOString(),
    raw_name: row.raw_name.trim(), raw_value: value, raw_unit: row.raw_unit.trim(), reference_low: low, reference_high: high,
  };
}

export function extractCandidates(lines, registry, conversions, date) {
  const names = registry.flatMap(marker => [marker.name, ...marker.aliases].map(name => ({ marker, name })))
    .sort((a, b) => b.name.length - a.name.length);
  const candidates = [];
  for (const line of lines) {
    const clean = line.trim();
    for (const { marker, name } of names) {
      if (!clean.toLowerCase().startsWith(name.toLowerCase() + ' ')) continue;
      const result = clean.slice(name.length).match(/^\s+([+-]?\d+(?:\.\d+)?)\s+(\S+)/);
      if (result) {
        const row = { raw_name: clean.slice(0, name.length), raw_value: result[1],
          raw_unit: result[2], date, reference_low: '', reference_high: '' };
        try {
          if (reviewResult(row, [marker], conversions)) candidates.push(row);
        } catch {
          // Preserve the original; unrecognized or ambiguous lines are transcribed by a person.
        }
      }
      break;
    }
    if (candidates.length === MAX_IMPORT_ROWS) break;
  }
  return candidates;
}

export function pairedAssociation(observations, context, field) {
  const byDate = new Map(context.filter(row => row[field] !== null && row[field] !== undefined)
    .map(row => [row.date, Number(row[field])]));
  const daily = new Map();
  for (const result of observations) {
    const date = result.observed_at.slice(0, 10);
    if (!byDate.has(date)) continue;
    const [sum, count] = daily.get(date) ?? [0, 0];
    daily.set(date, [sum + Number(result.canonical_value), count + 1]);
  }
  const pairs = [...daily].map(([date, [sum, count]]) => [sum / count, byDate.get(date)]);
  if (pairs.length < 3) return { count: pairs.length, correlation: null };
  const n = pairs.length;
  const meanX = pairs.reduce((sum, [x]) => sum + x, 0) / n;
  const meanY = pairs.reduce((sum, [, y]) => sum + y, 0) / n;
  let xy = 0, xx = 0, yy = 0;
  for (const [x, y] of pairs) {
    xy += (x - meanX) * (y - meanY);
    xx += (x - meanX) ** 2;
    yy += (y - meanY) ** 2;
  }
  return { count: n, correlation: xx && yy ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))) : null };
}

export function integrationCandidate({ provider, externalId, collectedOn, name, value, unit }) {
  if (![provider, externalId, collectedOn, name, value, unit].every(field => field !== undefined && String(field).trim())) {
    throw new Error('Integration observations need a provider, source identifier, date, biomarker, value, and unit.');
  }
  return { provider, externalId, row: { raw_name: String(name), raw_value: String(value),
    raw_unit: String(unit), date: collectedOn, reference_low: '', reference_high: '' } };
}
