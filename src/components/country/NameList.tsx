import "./name-list.css";

export interface NamedPost {
  name: string;
  role: string;
}

/** People and what they do, in as many columns as fit. For a cabinet or a court, not for something to compare. */
export function NameList({ people }: { people: readonly NamedPost[] }) {
  return (
    <ul className="name-list">
      {people.map(({ name, role }) => (
        <li key={`${name} ${role}`}>
          <b>{name}</b>
          <span>{role}</span>
        </li>
      ))}
    </ul>
  );
}
