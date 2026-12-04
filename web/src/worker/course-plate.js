/* a course's plate, in restraint: a field, two washes, one line, and the sun crossing it week by week. SIS: the sea's horizon;
   Fashion AI: one empire line. Shared by /courses (built in) and the worker's card faces */
export function plate(course, wk) {
  const [c1, c2, c3] = course.c.map(v => 'var(' + v + ')'), sis = course.look === 'sis';
  const t = (wk - 1) / 11, sx = 80 + t * 240, sy = 96 - Math.sin(Math.PI * t) * 40;
  const ln = 'fill="none" stroke="var(--ink)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"';
  let o = '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">';
  o += '<ellipse class="wc" cx="' + (sis ? 250 : 150) + '" cy="190" rx="150" ry="70" fill="' + c1 + '" opacity=".22" filter="url(#wc)"/>';
  o += '<ellipse class="wc" cx="' + (sis ? 130 : 270) + '" cy="150" rx="90" ry="50" fill="' + c2 + '" opacity=".16" filter="url(#wc)"/>';
  o += '<circle cx="' + sx.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="13" fill="' + c3 + '" opacity=".9"/>';
  if (sis) o += '<path d="M24 206H376" ' + ln + '/>';
  else o += '<path d="M182 96Q200 104 218 96M182 96L178 118M218 96L222 118M178 118H222M178 118C170 170 156 226 146 262M222 118C230 170 244 226 254 262" ' + ln + '/>';
  return o + '</svg>';
}
