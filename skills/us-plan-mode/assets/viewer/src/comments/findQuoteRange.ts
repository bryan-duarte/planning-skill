interface CharacterPosition {
  node: Text;
  offset: number;
}

const WHITESPACE = /\s/;
const ALL_WHITESPACE = /\s+/g;

function collectVisibleCharacters(root: HTMLElement): { text: string; positions: CharacterPosition[] } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const positions: CharacterPosition[] = [];
  let text = "";
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const textNode = node as Text;
    const content = textNode.data;
    for (let offset = 0; offset < content.length; offset += 1) {
      const character = content[offset] ?? "";
      if (WHITESPACE.test(character)) continue;
      text += character;
      positions.push({ node: textNode, offset });
    }
  }
  return { text, positions };
}

export function findQuoteRange(root: HTMLElement, quote: string): Range | null {
  const needle = quote.replace(ALL_WHITESPACE, "");
  if (!needle) return null;
  const { text, positions } = collectVisibleCharacters(root);
  const startIndex = text.indexOf(needle);
  if (startIndex === -1) return null;
  const start = positions[startIndex];
  const end = positions[startIndex + needle.length - 1];
  if (!start || !end) return null;
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset + 1);
  return range;
}
