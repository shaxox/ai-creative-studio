import './Toolbar.css';

const MENU_ITEMS = [
  'File',
  'Edit',
  'View',
  'Workflow',
  'Run',
  'Flows',
  'Share',
  'Settings',
] as const;

export function Toolbar() {
  return (
    <header className="toolbar" role="toolbar" aria-label="Application toolbar">
      <div className="toolbar__brand">
        <span className="toolbar__logo" aria-hidden="true">◆</span>
        <span className="toolbar__name">Flowman</span>
      </div>

      <nav className="toolbar__menu" aria-label="Main menu">
        {MENU_ITEMS.map((item) => (
          <button
            key={item}
            className="toolbar__menu-item"
            type="button"
            aria-haspopup="menu"
          >
            {item}
          </button>
        ))}
      </nav>

      <div className="toolbar__spacer" />

      <div className="toolbar__actions">
        <span className="toolbar__status" aria-label="Status">
          Ready
        </span>
      </div>
    </header>
  );
}
