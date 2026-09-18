import { useState } from 'react';
import { useFlowmanStore } from '../../store';
import { createProject, DURATION_PRESETS } from '../../engine/ProjectManager';
import './ProjectWizard.css';

export function ProjectWizard() {
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState(40);
  const [customDuration, setCustomDuration] = useState('');
  const [isCustom, setIsCustom] = useState(false);

  const setProject = useFlowmanStore((s) => s.setProject);
  const setCurrentView = useFlowmanStore((s) => s.setCurrentView);

  const effectiveDuration = isCustom
    ? parseInt(customDuration, 10) || 40
    : duration;

  const canCreate = prompt.trim().length > 0 && effectiveDuration > 0;

  const handleCreate = () => {
    if (!canCreate) return;

    const project = createProject({
      prompt: prompt.trim(),
      targetDuration: effectiveDuration,
    });

    setProject(project);
    setCurrentView('canvas');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.ctrlKey && canCreate) {
      handleCreate();
    }
  };

  return (
    <div className="wizard" onKeyDown={handleKeyDown}>
      <div className="wizard__card">
        {/* Header */}
        <div className="wizard__header">
          <div className="wizard__icon" aria-hidden="true">◆</div>
          <h1 className="wizard__title">New Project</h1>
          <p className="wizard__subtitle">
            Describe your vision. The AI pipeline will generate script, storyboard, 
            shots, and assets from your prompt.
          </p>
        </div>

        {/* Prompt */}
        <div className="wizard__section">
          <label className="wizard__label" htmlFor="wizard-prompt">
            Creative Brief
          </label>
          <textarea
            id="wizard-prompt"
            className="wizard__textarea"
            placeholder="A luxury watch advertisement featuring a sleek titanium timepiece, dramatic lighting, urban rooftop at golden hour..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={5}
          />
        </div>

        {/* Duration */}
        <div className="wizard__section">
          <label className="wizard__label">Target Duration</label>
          <div className="wizard__duration-grid">
            {DURATION_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                className={`wizard__duration-btn ${
                  !isCustom && duration === preset.value
                    ? 'wizard__duration-btn--active'
                    : ''
                }`}
                onClick={() => {
                  setDuration(preset.value);
                  setIsCustom(false);
                }}
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              className={`wizard__duration-btn ${
                isCustom ? 'wizard__duration-btn--active' : ''
              }`}
              onClick={() => setIsCustom(true)}
            >
              Custom
            </button>
          </div>

          {isCustom && (
            <div className="wizard__custom-duration">
              <input
                type="number"
                className="wizard__input"
                placeholder="Duration in seconds"
                value={customDuration}
                onChange={(e) => setCustomDuration(e.target.value)}
                min={5}
                max={3600}
              />
              <span className="wizard__input-suffix">seconds</span>
            </div>
          )}
        </div>

        {/* Create */}
        <div className="wizard__actions">
          <button
            type="button"
            className="wizard__create-btn"
            disabled={!canCreate}
            onClick={handleCreate}
          >
            Create Project
          </button>
          <p className="wizard__hint">Ctrl + Enter</p>
        </div>
      </div>
    </div>
  );
}
