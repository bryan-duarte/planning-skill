import type { Token } from "prism-react-renderer";

const TOKEN_CLASS_PREFIX = "tok-";

function tokenClassName(token: Token): string {
  return token.types.map((type) => `${TOKEN_CLASS_PREFIX}${type}`).join(" ");
}

export function TokenLine({ tokens }: { tokens: Token[] | undefined }) {
  if (!tokens) return null;
  return (
    <>
      {tokens.map((token, tokenIndex) => (
        <span key={tokenIndex} className={tokenClassName(token)}>
          {token.content}
        </span>
      ))}
    </>
  );
}
