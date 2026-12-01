import {
  createId,
  type Category,
  type CategoryType,
} from "@65coins/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../../db/database";
import { nextSortOrder } from "../../lib/categoryOrder";
import { APP_COLORS } from "../../lib/palette";
import { SheetPortal } from "../SheetPortal";
import {
  CATEGORY_ICON_KEYS,
  CategoryIcon,
  isCategoryIconKey,
  type CategoryIconKey,
} from "./categoryIcons";

export const CATEGORY_COLORS = APP_COLORS;

type Props = {
  type: CategoryType;
  /** Existing category being edited (parent or subcategory). */
  category?: Category;
  /** When set, form creates/edits a subcategory under this parent. */
  parent?: Category;
  onClose: () => void;
};

export function CategoryFormSheet({ type, category, parent, onClose }: Props) {
  const { t } = useTranslation();
  const editing = !!category;
  const isSubcategory = !!parent || !!category?.parentId;
  const parentId = parent?.id ?? category?.parentId ?? null;

  const [name, setName] = useState(category?.name ?? "");
  const [color, setColor] = useState<string>(
    category?.color ??
      parent?.color ??
      (type === "income" ? "#4DB6AC" : "#E57373"),
  );
  const [icon, setIcon] = useState<CategoryIconKey>(
    category && isCategoryIconKey(category.icon)
      ? category.icon
      : parent && isCategoryIconKey(parent.icon)
        ? parent.icon
        : "circle",
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [subDraft, setSubDraft] = useState<Category | "new" | null>(null);

  const children = useLiveQuery(async () => {
    if (!category || category.parentId) return [];
    return db.categories
      .filter((c) => c.parentId === category.id && !c.deletedAt)
      .toArray()
      .then((list) =>
        list.sort((a, b) => a.name.localeCompare(b.name)),
      );
  }, [category?.id, category?.parentId]);

  async function save() {
    const trimmed = name.trim().slice(0, 30);
    if (!trimmed) {
      setError(t("categories.nameRequired"));
      return;
    }
    setSaving(true);
    setError(null);
    const ts = new Date().toISOString();
    try {
      if (category) {
        await db.categories.put({
          ...category,
          name: trimmed,
          icon,
          color,
          updatedAt: ts,
        });
      } else {
        const siblingType = parent?.type ?? type;
        const siblings = await db.categories
          .filter(
            (c) =>
              !c.deletedAt &&
              c.type === siblingType &&
              (c.parentId ?? null) === parentId,
          )
          .toArray();
        const sortOrder = nextSortOrder(siblings);
        await db.categories.add({
          id: createId(),
          name: trimmed,
          type: siblingType,
          parentId,
          icon,
          color,
          ...(sortOrder !== undefined ? { sortOrder } : {}),
          createdAt: ts,
          updatedAt: ts,
          deletedAt: null,
        });
      }
      onClose();
    } catch {
      setError(t("categories.saveError"));
      setSaving(false);
    }
  }

  /** Soft-delete: keep row + history; hide from pickers via deletedAt. */
  async function remove() {
    if (!category) return;
    setSaving(true);
    setError(null);
    const ts = new Date().toISOString();
    try {
      if (category.parentId) {
        await db.categories.put({
          ...category,
          deletedAt: ts,
          updatedAt: ts,
        });
      } else {
        const kids = await db.categories
          .filter((c) => c.parentId === category.id && !c.deletedAt)
          .toArray();
        await db.transaction("rw", db.categories, async () => {
          await db.categories.put({
            ...category,
            deletedAt: ts,
            updatedAt: ts,
          });
          for (const child of kids) {
            await db.categories.put({
              ...child,
              deletedAt: ts,
              updatedAt: ts,
            });
          }
        });
      }
      onClose();
    } catch {
      setError(t("categories.deleteError"));
      setSaving(false);
      setConfirmDelete(false);
    }
  }

  const title = isSubcategory
    ? editing
      ? t("categories.editSubcategory")
      : t("categories.addSubcategory")
    : editing
      ? t("categories.edit")
      : t("categories.add");

  return (
    <>
      <SheetPortal>
        <div className="sheet-root" role="dialog" aria-modal="true">
          <button
            type="button"
            className="sheet-backdrop"
            aria-label={t("common.cancel")}
            onClick={onClose}
          />
          <div className="sheet">
            <div className="sheet__handle" />
            <h2 className="category-form__title">{title}</h2>

            {parent && (
              <p className="muted category-form__parent-hint">
                {t("categories.parentCategory")}: {parent.name}
              </p>
            )}

            <div className="category-form__preview">
              <span
                className="category-grid__icon category-grid__icon--with-glyph"
                style={{ background: color }}
              >
                <CategoryIcon name={icon} size={32} />
              </span>
              <span className="category-form__preview-name">
                {name.trim() || t("categories.namePlaceholder")}
              </span>
            </div>

            <label className="category-form__field">
              <span>{t("categories.name")}</span>
              <input
                value={name}
                maxLength={30}
                onChange={(e) => setName(e.target.value.slice(0, 30))}
                placeholder={t("categories.namePlaceholder")}
                autoFocus
              />
            </label>

            <div className="category-form__field">
              <span>{t("categories.color")}</span>
              <div className="category-form__swatches">
                {CATEGORY_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={
                      color === c
                        ? "category-form__swatch active"
                        : "category-form__swatch"
                    }
                    style={{ background: c }}
                    aria-label={c}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>
            </div>

            <div className="category-form__field">
              <span>{t("categories.icon")}</span>
              <div className="category-form__icons">
                {CATEGORY_ICON_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={
                      icon === key
                        ? "category-form__icon-btn active"
                        : "category-form__icon-btn"
                    }
                    aria-label={key}
                    onClick={() => setIcon(key)}
                  >
                    <CategoryIcon name={key} size={40} />
                  </button>
                ))}
              </div>
            </div>

            {editing && !isSubcategory && (
              <div className="category-form__field">
                <div className="category-form__subhead">
                  <span>{t("categories.subcategories")}</span>
                  <button
                    type="button"
                    className="category-form__add-sub"
                    onClick={() => setSubDraft("new")}
                  >
                    {t("categories.addSubcategory")}
                  </button>
                </div>
                {!children || children.length === 0 ? (
                  <p className="muted category-form__sub-empty">
                    {t("categories.subcategoriesEmpty")}
                  </p>
                ) : (
                  <div className="category-form__sub-list">
                    {children.map((child) => (
                      <button
                        key={child.id}
                        type="button"
                        className="category-form__sub-item"
                        onClick={() => setSubDraft(child)}
                      >
                        <span
                          className="category-form__sub-swatch"
                          style={{ background: child.color }}
                        >
                          <CategoryIcon name={child.icon} size={14} />
                        </span>
                        <span>{child.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {error ? <p className="form-error">{error}</p> : null}

            {editing && confirmDelete && (
              <div className="category-form__delete-confirm">
                <p>
                  {isSubcategory
                    ? t("categories.deleteSubcategoryConfirm")
                    : t("categories.deleteConfirm")}
                </p>
                <div className="category-form__actions">
                  <button
                    type="button"
                    className="category-form__cancel"
                    disabled={saving}
                    onClick={() => setConfirmDelete(false)}
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="button"
                    className="category-form__delete"
                    disabled={saving}
                    onClick={() => void remove()}
                  >
                    {t("categories.delete")}
                  </button>
                </div>
              </div>
            )}

            {!confirmDelete && (
              <div className="category-form__actions">
                <button
                  type="button"
                  className="category-form__cancel"
                  onClick={onClose}
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  className="category-form__save"
                  disabled={saving}
                  onClick={() => void save()}
                >
                  {t("categories.save")}
                </button>
              </div>
            )}

            {editing && !confirmDelete && (
              <button
                type="button"
                className="category-form__delete-link"
                disabled={saving}
                onClick={() => setConfirmDelete(true)}
              >
                {t("categories.delete")}
              </button>
            )}
          </div>
        </div>
      </SheetPortal>

      {subDraft && category && !category.parentId && (
        <CategoryFormSheet
          type={type}
          parent={category}
          category={subDraft === "new" ? undefined : subDraft}
          onClose={() => setSubDraft(null)}
        />
      )}
    </>
  );
}
