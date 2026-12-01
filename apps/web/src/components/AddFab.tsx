import { Link } from "react-router-dom";

type Props = {
  label: string;
} & ({ to: string; onClick?: never } | { to?: never; onClick: () => void });

function PlusIcon() {
  return (
    <svg
      className="fab__icon"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      aria-hidden
    >
      <path
        d="M12 5.25a.75.75 0 0 1 .75.75v5.25H18a.75.75 0 0 1 0 1.5h-5.25V18a.75.75 0 0 1-1.5 0v-5.25H6a.75.75 0 0 1 0-1.5h5.25V6a.75.75 0 0 1 .75-.75Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Shared Liquid Glass “+” control (transactions & categories). */
export function AddFab({ label, to, onClick }: Props) {
  if (to) {
    return (
      <Link to={to} className="fab" aria-label={label}>
        <PlusIcon />
      </Link>
    );
  }

  return (
    <button type="button" className="fab" aria-label={label} onClick={onClick}>
      <PlusIcon />
    </button>
  );
}
