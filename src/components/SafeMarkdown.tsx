import type { ReactNode } from 'react';

interface SafeMarkdownProps {
  content: string;
}

/**
 * Lightweight XSS-safe renderer for AI tutor responses.
 * Renders headings, bullet lists, numbered lists, bold **text**, inline `code`,
 * and subtle [citation] highlights purely with React nodes (no dangerouslySetInnerHTML).
 */
export function SafeMarkdown({ content }: SafeMarkdownProps) {
  const renderInline = (text: string): ReactNode[] => {
    const nodes: ReactNode[] = [];
    // Match **bold**, `code`, or [source citation]
    const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]{1,80}\])/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let key = 0;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        nodes.push(text.slice(lastIndex, match.index));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        nodes.push(
          <strong key={key++} className="font-semibold text-[#0F1F24] dark:text-white">
            {token.slice(2, -2)}
          </strong>
        );
      } else if (token.startsWith('`') && token.endsWith('`')) {
        nodes.push(
          <code
            key={key++}
            className="px-1 py-0.5 text-[12px] font-mono rounded bg-[#EDF1F1] dark:bg-[#243439] text-[#0B5659] dark:text-[#78D3D3]"
          >
            {token.slice(1, -1)}
          </code>
        );
      } else if (token.startsWith('[') && token.endsWith(']')) {
        nodes.push(
          <span
            key={key++}
            className="inline-block text-[11px] font-medium text-[#0E6B6E] dark:text-[#6ECACA] mx-0.5"
          >
            {token}
          </span>
        );
      } else {
        nodes.push(token);
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
      nodes.push(text.slice(lastIndex));
    }
    return nodes;
  };

  const lines = content.split(/\r?\n/);
  const elements: ReactNode[] = [];
  let listItems: ReactNode[] = [];
  let listOrdered = false;
  let blockKey = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    if (listOrdered) {
      elements.push(
        <ol
          key={`list-${blockKey++}`}
          className="list-decimal pr-5 space-y-1.5 text-sm leading-relaxed"
        >
          {listItems}
        </ol>
      );
    } else {
      elements.push(
        <ul
          key={`list-${blockKey++}`}
          className="list-disc pr-5 space-y-1.5 text-sm leading-relaxed"
        >
          {listItems}
        </ul>
      );
    }
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line.startsWith('### ')) {
      flushList();
      elements.push(
        <h4
          key={`h-${blockKey++}`}
          className="font-display text-sm font-bold text-[#0F1F24] dark:text-white pt-1"
        >
          {renderInline(line.slice(4))}
        </h4>
      );
      continue;
    }

    if (line.startsWith('## ') || line.startsWith('# ')) {
      flushList();
      const text = line.replace(/^#{1,3}\s+/, '');
      elements.push(
        <h3
          key={`h-${blockKey++}`}
          className="font-display text-base font-bold text-[#0F1F24] dark:text-white pt-1"
        >
          {renderInline(text)}
        </h3>
      );
      continue;
    }

    const bulletMatch = /^[-*•]\s+(.*)$/.exec(line);
    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) flushList();
      listOrdered = false;
      listItems.push(<li key={`li-${blockKey++}`}>{renderInline(bulletMatch[1])}</li>);
      continue;
    }

    const orderedMatch = /^\d+[.)]\s+(.*)$/.exec(line);
    if (orderedMatch) {
      if (listItems.length > 0 && !listOrdered) flushList();
      listOrdered = true;
      listItems.push(<li key={`li-${blockKey++}`}>{renderInline(orderedMatch[1])}</li>);
      continue;
    }

    flushList();
    elements.push(
      <p key={`p-${blockKey++}`} className="text-sm leading-relaxed">
        {renderInline(line)}
      </p>
    );
  }

  flushList();

  return <div className="space-y-2.5 text-[#22363C] dark:text-[#D5E1E4]">{elements}</div>;
}
