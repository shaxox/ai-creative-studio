import { ReactFlowProvider } from '@xyflow/react';
import { AppShell } from './components/layout/AppShell';
import { ProjectWizard } from './components/project/ProjectWizard';
import { useProject } from './store';

function App() {
  const project = useProject();

  // No project loaded — show the creation wizard
  if (!project) {
    return <ProjectWizard />;
  }

  // Project loaded — show the main workspace
  return (
    <ReactFlowProvider>
      <AppShell />
    </ReactFlowProvider>
  );
}

export default App;
