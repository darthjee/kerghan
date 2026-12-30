const LABEL_STYLE = { overflowWrap: 'anywhere', whiteSpace: 'normal' };

/**
 * An issue's labels as plain text badges, shared by the issue list and the issue page. No GitHub
 * colors: only names are stored.
 *
 * @description Names are React text (S1) and wrap anywhere. Renders nothing without labels.
 * @param {{labels: (Array<string>|undefined)}} props - The label names, already ordered.
 * @returns {(React.ReactElement|null)} The badges.
 */
export default function IssueLabels({ labels }) {
  if (!labels?.length) {
    return null;
  }

  return (
    <span className="d-flex flex-wrap gap-1 my-1">
      {labels.map((name) => (
        <span key={name} className="badge text-bg-light border text-start" style={LABEL_STYLE}>{name}</span>
      ))}
    </span>
  );
}
