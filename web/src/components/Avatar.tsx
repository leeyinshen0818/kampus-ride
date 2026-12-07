import type { Person } from '../../../shared/types';

export default function Avatar({ person, size = 32 }: { person: Person; size?: number }) {
  const style = { width: size, height: size, fontSize: size * 0.45 };
  if (person.photo_url) return <img className="avatar" src={person.photo_url} alt="" style={style} />;
  return (
    <span className="avatar" style={style}>
      {(person.first_name || '?').slice(0, 1).toUpperCase()}
    </span>
  );
}
