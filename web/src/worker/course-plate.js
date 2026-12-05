/* a course's plate, in restraint: a field, two washes, the sun crossing it week by week, and one mark for the week's idea, never its
   picture. SIS by its sea's horizon, Fashion AI by its ground; each week's mark drawn in a line or two. Shared by /courses and the card faces */
const SIS = [
  /* stand where they are */ L => 'M200 206V168' + '" ' + L + '/><circle cx="200" cy="162" r="4" fill="var(--ink)',
  /* asked five times, each shorter */ L => [0, 1, 2, 3, 4].map(i => 'M' + (130 + i * 14) + ' ' + (222 + i * 14) + 'H' + (270 - i * 14)).join('') + '" ' + L,
  /* someone else's words */ L => 'M130 206Q200 150 270 206" ' + L + ' stroke-dasharray="2 5"/><circle cx="130" cy="206" r="4" fill="var(--ink)"/><circle cx="270" cy="206" r="4" fill="var(--ink)',
  /* what holds it down */ L => 'M24 206H170Q200 222 230 206H376" ' + L + '/><rect x="178" y="176" width="44" height="34" fill="var(--ink)',
  /* given and taken */ L => 'M150 190a20 20 0 1 0 .1 0M250 190a20 20 0 1 0 .1 0M170 176Q200 150 230 176M230 204Q200 230 170 204" ' + L,
  /* a long blank to fill */ L => 'M184 20V290M216 20V290M184 20H216" ' + L,
  /* the way across */ L => 'M24 206H200" ' + L + '/><path d="M200 206H376" ' + L + ' stroke-dasharray="6 6',
  /* where it fails */ L => 'M24 206H190L206 196M214 214L224 206H376" ' + L,
  /* six, some struck */ L => [0, 1, 2, 3, 4, 5].map(i => 'M150 ' + (150 + i * 16) + 'H' + ([250, 210, 250, 180, 240, 200][i])).join('') + '" ' + L,
  /* cut short */ L => 'M24 206H200M200 196V216" ' + L,
  /* twice the same */ L => 'M160 150H230V230H160ZM176 166H246V246H176Z" ' + L,
  /* back where it began */ L => 'M24 206H376" ' + L + '/><circle cx="80" cy="96" r="13" fill="none" stroke="var(--ink)" stroke-width="1.2'
];
const FAI = [
  /* a walk */ L => 'M40 240C90 210 120 260 170 232S250 200 290 236S350 250 370 224" ' + L,
  /* items, one under another */ L => [0, 1, 2, 3, 4, 5, 6].map(i => 'M178 ' + (128 + i * 18) + 'H' + (222 - (i % 3) * 8)).join('') + 'M170 114V256M230 114V256" ' + L,
  /* half filled, half left */ L => 'M150 140H250V250H150Z" ' + L + '/><rect x="150" y="140" width="50" height="110" fill="var(--ink)" opacity=".75',
  /* deeper each time */ L => [0, 1, 2, 3, 4].map(i => '<rect x="140" y="' + (130 + i * 24) + '" width="120" height="16" fill="var(--ink)" opacity="' + (0.12 + i * 0.2).toFixed(2) + '"/>').join('').slice(1) + '<path d="M0 0" ' + L,
  /* turned over */ L => 'M160 140H240L200 196ZM160 252H240L200 196" ' + L,
  /* said and heard */ L => 'M170 160A40 40 0 0 1 170 240M196 146A60 60 0 0 1 196 254M222 132A80 80 0 0 1 222 268" ' + L,
  /* what it costs */ L => [150, 158, 162, 172, 180, 184, 196, 202, 214, 218, 230, 240, 246].map((x, i) => 'M' + x + ' 150V' + (i % 4 ? 240 : 250)).join('') + '" ' + L,
  /* one of three */ L => 'M200 270V200M200 200L140 130M200 200V120M200 200L260 130" ' + L,
  /* six, no words */ L => [0, 1, 2, 3, 4, 5].map(i => 'M' + (82 + i * 42) + ' 180h34v44h-34Z').join('') + '" ' + L,
  /* the one that holds it */ L => 'M150 150H250V240H150Z" ' + L + '/><path d="M134 134H266V256H134Z" ' + L + ' opacity=".35',
  /* said large */ L => '<rect x="40" y="182" width="320" height="34" fill="var(--ink)"/>'.slice(1) + '<path d="M0 0" ' + L,
  /* let in */ L => 'M130 160H270V178A12 12 0 0 0 270 202V220H130V202A12 12 0 0 0 130 178Z" ' + L + '/><path d="M214 160V220" ' + L + ' stroke-dasharray="3 4'
];
export function plate(course, wk) {
  const [c1, c2, c3] = course.c.map(v => 'var(' + v + ')'), sis = course.look === 'sis';
  const t = (wk - 1) / 11, sx = 80 + t * 240, sy = 96 - Math.sin(Math.PI * t) * 40;
  const L = 'fill="none" stroke="var(--ink)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"';
  let o = '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">';
  o += '<ellipse class="wc" cx="' + (sis ? 250 : 150) + '" cy="190" rx="150" ry="70" fill="' + c1 + '" opacity=".22" filter="url(#wc)"/>';
  o += '<ellipse class="wc" cx="' + (sis ? 130 : 270) + '" cy="150" rx="90" ry="50" fill="' + c2 + '" opacity=".16" filter="url(#wc)"/>';
  o += '<circle cx="' + sx.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="13" fill="' + c3 + '" opacity=".9"/>';
  const m = (sis ? SIS : FAI)[(wk - 1) % 12];
  if (sis && wk !== 1 && wk !== 4 && wk !== 7 && wk !== 8 && wk !== 10 && wk !== 12) o += '<path d="M24 206H376" ' + L + ' opacity=".35"/>';
  let d = m(L); if (d.slice(-1) !== '"') d += '"'; o += d.charAt(0) === 'r' ? '<' + d + '/>' : '<path d="' + d + '/>';
  return o + '</svg>';
}
/* the week's mark alone, in black on nothing, for a print: the small device a week leaves the student to carry on their paper */
export function mark(course, wk) {
  const L = 'fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"', m = (course.look === 'sis' ? SIS : FAI)[(wk - 1) % 12];
  let d = m(L).replace(/var\(--ink\)/g, '#000').replace(/stroke-width="1.2"/g, 'stroke-width="5"'); if (d.slice(-1) !== '"') d += '"';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">' + (d.charAt(0) === 'r' ? '<' + d + '/>' : '<path d="' + d + '/>') + '</svg>';
}
