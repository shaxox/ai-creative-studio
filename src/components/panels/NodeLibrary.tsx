import { useState } from 'react';
import './NodeLibrary.css';

import { getNodeDefinitionsByCategory } from '../../nodes/registry';

/* -------- Component -------- */

export function NodeLibrary() {
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const toggleCategory = (categoryId: string) => {
    setCollapsed((prev) => ({ ...prev, [categoryId]: !prev[categoryId] }));
  };

  const queryLower = searchQuery.toLowerCase();
  const categories = getNodeDefinitionsByCategory();
  
  const filteredCategories = categories.map((cat) => ({
    ...cat,
    nodes: cat.nodes.filter((n) =>
      n.label.toLowerCase().includes(queryLower)
    ),
  })).filter((cat) => cat.nodes.length > 0);

  return (
    <aside className="node-library" aria-label="Node library">
      <div className="node-library__header">
        <h2 className="node-library__title">Nodes</h2>
      </div>

      <div className="node-library__search">
        <input
          className="node-library__search-input"
          type="text"
          placeholder="Search nodes…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="Search nodes"
        />
      </div>

      <div className="node-library__list">
        {filteredCategories.length === 0 && (
          <div className="node-library__empty">No matching nodes</div>
        )}

        {filteredCategories.map((category) => {
          const isCollapsed = collapsed[category.id] ?? false;

          return (
            <div className="node-category" key={category.id}>
              <button
                className="node-category__header"
                type="button"
                onClick={() => toggleCategory(category.id)}
                aria-expanded={!isCollapsed}
              >
                <span
                  className="node-category__indicator"
                  style={{ backgroundColor: category.color }}
                />
                <span className="node-category__label">{category.label}</span>
                <span
                  className={`node-category__chevron ${isCollapsed ? 'node-category__chevron--collapsed' : ''}`}
                  aria-hidden="true"
                >
                  ›
                </span>
              </button>

              {!isCollapsed && (
                <ul className="node-category__nodes">
                  {category.nodes.map((node) => (
                    <li key={node.id}>
                      <div
                        className="node-card"
                        role="button"
                        tabIndex={0}
                        aria-label={`Add ${node.label} node`}
                      >
                        <span
                          className="node-card__dot"
                          style={{ backgroundColor: category.color }}
                          aria-hidden="true"
                        />
                        <span className="node-card__label">{node.label}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
