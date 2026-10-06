const inlineFormatting = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;

export default function FormattedMessage({ children }) {
  return children.split(inlineFormatting).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={index} className="rounded bg-slate-200 px-1">{part.slice(1, -1)}</code>;
    }
    return part;
  });
}
