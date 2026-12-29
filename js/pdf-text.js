// PDF.js sometimes splits a single word into several runs, or omits hasEOL.
export function pageText(items) {
  const lines = [];
  let line = "", previous;
  function flush() {
    if (line.trim()) lines.push(line.trim());
    previous = null;
    line = "";
  }
  for (const item of items) {
    if (typeof item.str !== "string") continue;
    if (item.str.trim()) {
      if (previous) {
        const [x, y] = item.transform.slice(4);
        const [left, baseline] = previous.transform.slice(4);
        const size = Math.min(item.height || 10, previous.height || 10);
        const gap = x - left - previous.width;
        if (Math.abs(y - baseline) > size * 0.55 || gap > 2 * size) flush();
        else if (gap > size * 0.15 && !line.endsWith(" ")) line += " ";
      }
      line += item.str;
      previous = item;
    } else if (item.str && line) line += " ";
    if (item.hasEOL) flush();
  }
  flush();
  return lines.join("\n").normalize("NFKC");
}
