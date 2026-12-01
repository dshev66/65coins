import { useTranslation } from "react-i18next";
import { NavLink } from "react-router-dom";

const items = [
  { to: "/accounts", key: "accounts", icon: "A" },
  { to: "/categories", key: "categories", icon: "C" },
  { to: "/transactions", key: "transactions", icon: "T" },
  { to: "/overview", key: "overview", icon: "O" },
] as const;

export function BottomNav() {
  const { t } = useTranslation();

  return (
    <nav className="bottom-nav" aria-label="Primary">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) => (isActive ? "active" : undefined)}
        >
          <span className="bottom-nav__icon" aria-hidden>
            {item.icon}
          </span>
          <span>{t(`nav.${item.key}`)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
