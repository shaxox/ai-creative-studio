import { Toolbar } from '../toolbar/Toolbar';
import { NodeLibrary } from '../panels/NodeLibrary';
import { Inspector } from '../panels/Inspector';
import { WorkflowCanvas } from '../canvas/WorkflowCanvas';
import './AppShell.css';

export function AppShell() {
  return (
    <div className="app-shell">
      <Toolbar />
      <div className="app-shell__body">
        <NodeLibrary />
        <main className="app-shell__canvas">
          <WorkflowCanvas />
        </main>
        <Inspector />
      </div>
    </div>
  );
}
