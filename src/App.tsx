import { ReactFlowProvider } from '@xyflow/react';
import { AppShell } from './components/layout/AppShell';

function App() {
  return (
    <ReactFlowProvider>
      <AppShell />
    </ReactFlowProvider>
  );
}

export default App;
