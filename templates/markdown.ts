export function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inline(text: string): string {
  let t = esc(text);
  // inline code
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  // bold then italic
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // links
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, href) => {
    const external = /^https?:\/\//.test(href);
    return `<a href="${href}"${external ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
  });
  return t;
}

export interface MarkdownEmbed {
  product?: (id: string) => string;
  game?: (slug: string) => string;
}

/** Small, safe markdown subset renderer for posts and static pages. */
export function renderMarkdown(md: string, embed: MarkdownEmbed = {}): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;

  const isSpecial = (l: string) => /^(#{2,4} |[-*] |\d+\. |> |\|)/.test(l.trim()) || l.trim() === '';

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === '') {
      i++;
      continue;
    }

    // embeds
    const emb = /^\[\[(product|game):([a-z0-9-]+)\]\]$/.exec(trimmed);
    if (emb) {
      if (emb[1] === 'product') out.push(embed.product ? embed.product(emb[2]) : '');
      else out.push(embed.game ? embed.game(emb[2]) : '');
      i++;
      continue;
    }

    // headings
    const h = /^(#{2,4}) (.+)$/.exec(trimmed);
    if (h) {
      const level = h[1].length;
      out.push(`<h${level}>${inline(h[2])}</h${level}>`);
      i++;
      continue;
    }

    // table
    if (trimmed.startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const cells = lines[i]
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      if (rows.length) {
        const [head, ...body] = rows;
        out.push('<div class="table-wrap"><table><thead><tr>' + head.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>');
        for (const r of body) out.push('<tr>' + r.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>');
        out.push('</tbody></table></div>');
      }
      continue;
    }

    // blockquote
    if (trimmed.startsWith('> ')) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        buf.push(lines[i].trim().slice(2));
        i++;
      }
      out.push(`<blockquote><p>${inline(buf.join(' '))}</p></blockquote>`);
      continue;
    }

    // unordered list
    if (/^[-*] /.test(trimmed)) {
      out.push('<ul>');
      while (i < lines.length && /^[-*] /.test(lines[i].trim())) {
        out.push(`<li>${inline(lines[i].trim().slice(2))}</li>`);
        i++;
      }
      out.push('</ul>');
      continue;
    }

    // ordered list
    if (/^\d+\. /.test(trimmed)) {
      out.push('<ol>');
      while (i < lines.length && /^\d+\. /.test(lines[i].trim())) {
        out.push(`<li>${inline(lines[i].trim().replace(/^\d+\. /, ''))}</li>`);
        i++;
      }
      out.push('</ol>');
      continue;
    }

    // paragraph (collect until blank or special)
    const buf: string[] = [trimmed];
    i++;
    while (i < lines.length && lines[i].trim() !== '' && !isSpecial(lines[i])) {
      buf.push(lines[i].trim());
      i++;
    }
    out.push(`<p>${inline(buf.join(' '))}</p>`);
  }

  return out.join('\n');
}
