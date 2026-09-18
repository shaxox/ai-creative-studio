import { useCallback, useRef } from 'react';
import { useReactFlow } from '@xyflow/react';
import { useFlowmanStore, useExecution } from '../../store';
import { ExecutionEngine } from '../../engine/execution/ExecutionEngine';
import { MockProvider } from '../../engine/providers/MockProvider';
import type { WorkflowGraph } from '../../engine/execution/types';
import './ExecutionPanel.css';

/** Convert the React Flow canvas state into a WorkflowGraph for the engine. */
function buildWorkflowGraph(rfNodes: any[], rfEdges: any[]): WorkflowGraph {
  return {
    nodes: rfNodes.map((n) => ({
      id: n.id,
      type: n.type ?? 'unknown',
      label: n.type ?? 'Unknown',
      data: n.data ?? {},
    })),
    edges: rfEdges.map((e) => ({
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle ?? 'default',
      target: e.target,
      targetHandle: e.targetHandle ?? 'default',
    })),
  };
}

export function ExecutionPanel() {
  const execution = useExecution();
  const { updateCurrentExecution, setCurrentExecution, addToHistory } =
    useFlowmanStore();
  const { getNodes, getEdges } = useReactFlow();
  const engineRef = useRef<ExecutionEngine | null>(null);

  const handleRun = useCallback(() => {
    const nodes = getNodes();
    const edges = getEdges();
    const graph = buildWorkflowGraph(nodes, edges);

    const provider = new MockProvider();
    const engine = new ExecutionEngine(provider);
    engineRef.current = engine;

    engine
      .execute(graph, (exec) => {
        updateCurrentExecution(exec);
      })
      .then((finalExec) => {
        addToHistory(finalExec);
      })
      .catch((err) => {
        console.error('Execution failed:', err);
      });
  }, [getNodes, getEdges, updateCurrentExecution, addToHistory]);

  const handleCancel = useCallback(() => {
    engineRef.current?.cancel();
  }, []);

  const handleClear = useCallback(() => {
    setCurrentExecution(null);
  }, [setCurrentExecution]);

  const isRunning = execution?.status === 'running';

  return (
    <div className="exec-panel">
      <div className="exec-panel__header">
        <h3 className="exec-panel__title">Execution</h3>
        <div className="exec-panel__actions">
          {!isRunning ? (
            <button
              type="button"
              className="exec-panel__btn exec-panel__btn--run"
              onClick={handleRun}
            >
              ▶ Run
            </button>
          ) : (
            <button
              type="button"
              className="exec-panel__btn exec-panel__btn--cancel"
              onClick={handleCancel}
            >
              ■ Cancel
            </button>
          )}
          {execution && !isRunning && (
            <button
              type="button"
              className="exec-panel__btn exec-panel__btn--clear"
              onClick={handleClear}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {execution && (
        <div className="exec-panel__body">
          {/* Overall status */}
          <div className="exec-panel__status">
            <span className={`exec-panel__badge exec-panel__badge--${execution.status}`}>
              {execution.status}
            </span>
            <span className="exec-panel__progress-text">
              {execution.progress}%
            </span>
          </div>

          {/* Overall progress bar */}
          <div className="exec-panel__progress-bar">
            <div
              className={`exec-panel__progress-fill exec-panel__progress-fill--${execution.status}`}
              style={{ width: `${execution.progress}%` }}
            />
          </div>

          {/* Per-node status */}
          <ul className="exec-panel__nodes">
            {execution.nodeExecutions.map((ne) => (
              <li key={ne.id} className="exec-node">
                <span className="exec-node__icon">
                  {ne.status === 'completed' && '✓'}
                  {ne.status === 'running' && '⟳'}
                  {ne.status === 'failed' && '✗'}
                  {ne.status === 'cancelled' && '⊘'}
                  {ne.status === 'skipped' && '—'}
                  {(ne.status === 'pending' || ne.status === 'queued') && '○'}
                </span>
                <span className="exec-node__label">{ne.nodeLabel}</span>
                <span className="exec-node__status">
                  {ne.status === 'running'
                    ? `${ne.progress}%`
                    : ne.status}
                </span>
                {ne.status === 'running' && (
                  <div className="exec-node__bar">
                    <div
                      className="exec-node__bar-fill"
                      style={{ width: `${ne.progress}%` }}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!execution && (
        <div className="exec-panel__empty">
          Click ▶ Run to execute the workflow.
        </div>
      )}
    </div>
  );
}
