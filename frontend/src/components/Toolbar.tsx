import { useEffect, useRef, useState } from 'react';
import type { ExtensionToolbarGroup } from '../types/extensions';

export interface ToolbarProps {
  groups: ExtensionToolbarGroup[];
  isLoading?: boolean;
  onInsertSnippet: (snippet: string) => void;
}

function isCompactSymbolGrid(group: ExtensionToolbarGroup): boolean {
  if (group.items.length === 0) {
    return false;
  }
  const shortLabelCount = group.items.filter(
    (item) => item.label.length <= 3
  ).length;
  return shortLabelCount * 2 >= group.items.length;
}

/**
 * Barra de herramientas dinámica construida exclusivamente desde los grupos
 * cargados en `/extensions/`.
 */
export function Toolbar({
  groups,
  isLoading = false,
  onInsertSnippet,
}: ToolbarProps) {
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [alignRight, setAlignRight] = useState<boolean>(false);
  const toolbarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openGroup) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (
        toolbarRef.current &&
        !toolbarRef.current.contains(event.target as Node)
      ) {
        setOpenGroup(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenGroup(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openGroup]);

  return (
    <div
      ref={toolbarRef}
      className="writing-toolbar"
      role="toolbar"
      aria-label="Barra de herramientas LaTeX"
    >
      {groups.length === 0 && isLoading ? (
        <span className="writing-toolbar__loading">
          Cargando herramientas...
        </span>
      ) : null}

      {groups.map((group) => {
        if (group.display === 'dropdown') {
          const isOpen = openGroup === group.group;
          const isGrid = isCompactSymbolGrid(group);

          return (
            <div key={group.group} className="writing-toolbar__dropdown">
              <button
                type="button"
                className="writing-toolbar__dropdown-trigger"
                data-toolbar-group={group.group}
                aria-expanded={isOpen}
                aria-haspopup="menu"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setAlignRight(rect.left + 260 > window.innerWidth);
                  setOpenGroup((prev) =>
                    prev === group.group ? null : group.group
                  );
                }}
              >
                {group.groupLabel} ▾
              </button>

              {isOpen ? (
                <div
                  className={[
                    'writing-toolbar__popover',
                    isGrid
                      ? 'writing-toolbar__popover--grid'
                      : 'writing-toolbar__popover--list',
                    alignRight ? 'writing-toolbar__popover--align-right' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  role="menu"
                >
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      className="writing-toolbar__menu-item"
                      data-toolbar-item={item.id}
                      title={item.tooltip}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onInsertSnippet(item.snippet);
                        setOpenGroup(null);
                      }}
                    >
                      {isGrid ? (
                        <span className="writing-toolbar__item-symbol">
                          {item.label}
                        </span>
                      ) : (
                        <>
                          <span className="writing-toolbar__item-label">
                            {item.label}
                          </span>
                          <span className="writing-toolbar__item-tooltip">
                            {item.tooltip}
                          </span>
                        </>
                      )}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          );
        }

        return (
          <div
            key={group.group}
            className="writing-toolbar__group"
            data-toolbar-group={group.group}
          >
            {group.groupLabel ? (
              <span className="writing-toolbar__group-label">
                {group.groupLabel}
              </span>
            ) : null}
            {group.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="writing-toolbar__btn"
                data-toolbar-item={item.id}
                title={
                  item.shortcut
                    ? `${item.tooltip} (${item.shortcut})`
                    : item.tooltip
                }
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onInsertSnippet(item.snippet)}
              >
                {item.label}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
