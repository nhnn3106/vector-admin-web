import React from 'react';

/** `**đậm**` trong một dòng; mọi thứ khác giữ nguyên dạng chữ (không render HTML từ model). */
const renderInline = (text: string) =>
  text.split(/(\*\*[^*]+\*\*)/g).map((chunk, index) =>
    chunk.startsWith('**') && chunk.endsWith('**') && chunk.length > 4 ? (
      <strong key={index} className="font-semibold">
        {chunk.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={index}>{chunk}</React.Fragment>
    ),
  );

type Block = { type: 'paragraph'; lines: string[] } | { type: 'list'; ordered: boolean; items: string[] };

const BULLET = /^\s*[-*•]\s+/;
const NUMBERED = /^\s*\d+[.)]\s+/;

/** Markdown tối giản cho câu trả lời của trợ lý: đoạn văn, danh sách gạch đầu dòng/đánh số, in đậm. */
export function AssistantMarkdown({ text }: { text: string }) {
  const blocks: Block[] = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/^#{1,6}\s+/, '');
    const ordered = NUMBERED.test(line);
    const last = blocks[blocks.length - 1];
    if (BULLET.test(line) || ordered) {
      const item = line.replace(ordered ? NUMBERED : BULLET, '');
      if (last?.type === 'list' && last.ordered === ordered) last.items.push(item);
      else blocks.push({ type: 'list', ordered, items: [item] });
    } else if (!line.trim()) {
      blocks.push({ type: 'paragraph', lines: [] });
    } else if (last?.type === 'paragraph') {
      last.lines.push(line);
    } else {
      blocks.push({ type: 'paragraph', lines: [line] });
    }
  }

  return (
    <div className="space-y-2 break-words">
      {blocks.map((block, index) => {
        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag key={index} className={`space-y-1 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'}`}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item)}</li>
              ))}
            </ListTag>
          );
        }
        if (!block.lines.length) return null;
        return (
          <p key={index}>
            {block.lines.map((line, lineIndex) => (
              <React.Fragment key={lineIndex}>
                {lineIndex > 0 && <br />}
                {renderInline(line)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
