import { validate } from './trace.mjs';

export const token = 'harborwatch';

// Keep the evidence visible both to an agent reading Markdown and a replay tool.
function card(title, description, data) {
  return ['# ' + title, '', description, '', 'Record', JSON.stringify(data), ''].join('\n');
}
export function cards(packet) {
  const {reports, ...header} = validate(packet);
  const roster = reports.map(r => r.id);
  const items = [
    ['index', card('Harborwatch / desk index', [
      header.title, header.scope, header.policy, 'Reports required: ' + roster.join(', '),
      ...Object.entries(header.claims).map(([id, text]) => id + ' — ' + text),
      'Trace each claim separately. + and - cite an observation; = credits a report for this claim.',
      'A question mark marks unknown attribution. In [key,left,right] one answer selects the branch everywhere.',
      'An origin entry is [group,description]. Multiple objects in a group count once.',
      'The questions list gives each question and its two possible replies. Never guess a reply.'
    ].join('\n'), { kind: 'index', header, roster })],
    ...reports.map(report => [
      report.id, card('Harborwatch / ' + report.name, report.text, { kind:'report', report })
    ])
  ];
  return new Map(items.map(([id, text]) => [id + '.md', text]));
}

export function unpack(text) {
  const split = text.split('\nRecord\n');
  if (split.length !== 2) throw Error('Malformed evidence record');
  return JSON.parse(split[1].trim());
}

// Accept the full declared roster only. No local file fills gaps in a search.
export function assemble(chunks) {
  const records = chunks.map(unpack);
  const heads = records.filter(r => r.kind === 'index');
  const rows = records.filter(r => r.kind === 'report').map(r => r.report);
  if (!heads.length) return { complete:false, reason:'Desk index absent' };
  if (heads.length !== 1 || rows.length + 1 !== records.length) throw Error('Unexpected evidence type or index');
  const { header, roster } = heads[0];
  if (!Array.isArray(roster) || !roster.length || new Set(roster).size !== roster.length)
    throw Error('Invalid roster');
  const byId = new Map(rows.map(r => [r.id, r]));
  if (rows.length !== byId.size || rows.some(r => !roster.includes(r.id))) throw Error('Unexpected or repeated report');
  const missing = roster.filter(id => !byId.has(id));
  if (missing.length) return { complete:false, reason:'Missing ' + missing.join(', ') };
  const packet = validate({...header, reports:roster.map(id => byId.get(id))});
  const expected = cards(packet);
  // Prose and structured records must agree byte for byte with the renderer.
  chunks.forEach((text, i) => {
    const id = records[i].kind === 'index' ? 'index' : records[i].report.id;
    const file = expected.get(id + '.md');
    const body = file.trimEnd();
    const locator = 'source: desk/' + id + '.md\nlocator: lines 1-' + file.split('\n').length + '\n\n';
    if (text.trimEnd() !== body && text.trimEnd() !== locator + body)
      throw Error('Record and text diverge for ' + id);
  });
  return {complete:true, packet};
}
