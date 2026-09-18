import type { Job, JobStatus, JobType } from '../engine/types';

export interface JobSlice {
  // State
  jobs: Job[];

  // Actions
  addJob: (job: Job) => void;
  updateJobStatus: (jobId: string, status: JobStatus, error?: string) => void;
  updateJobProgress: (jobId: string, progress: number) => void;
  removeJob: (jobId: string) => void;
  clearJobs: () => void;

  // Queries
  getJobsByProject: (projectId: string) => Job[];
  getJobsByType: (type: JobType) => Job[];
  getActiveJobs: () => Job[];
  getJobForTarget: (targetId: string, type: JobType) => Job | undefined;
}

export const createJobSlice = (
  set: any,
  get: any,
): JobSlice => ({
  jobs: [],

  addJob: (job) =>
    set((state: { jobs: Job[] }) => ({
      jobs: [...state.jobs, job],
    })),

  updateJobStatus: (jobId, status, error) =>
    set((state: { jobs: Job[] }) => ({
      jobs: state.jobs.map((job) =>
        job.id === jobId
          ? {
              ...job,
              status,
              error: error ?? job.error,
              startedAt:
                status === 'running' && !job.startedAt
                  ? new Date().toISOString()
                  : job.startedAt,
              completedAt:
                status === 'completed' || status === 'failed' || status === 'cancelled'
                  ? new Date().toISOString()
                  : job.completedAt,
              attempts:
                status === 'retrying' ? job.attempts + 1 : job.attempts,
            }
          : job,
      ),
    })),

  updateJobProgress: (jobId, progress) =>
    set((state: { jobs: Job[] }) => ({
      jobs: state.jobs.map((job) =>
        job.id === jobId ? { ...job, progress } : job,
      ),
    })),

  removeJob: (jobId) =>
    set((state: { jobs: Job[] }) => ({
      jobs: state.jobs.filter((job) => job.id !== jobId),
    })),

  clearJobs: () => set({ jobs: [] }),

  // Queries (read from current state via get())
  getJobsByProject: (projectId) =>
    (get() as { jobs: Job[] }).jobs.filter((j) => j.projectId === projectId),

  getJobsByType: (type) =>
    (get() as { jobs: Job[] }).jobs.filter((j) => j.type === type),

  getActiveJobs: () =>
    (get() as { jobs: Job[] }).jobs.filter(
      (j) => j.status === 'running' || j.status === 'queued' || j.status === 'retrying',
    ),

  getJobForTarget: (targetId, type) =>
    (get() as { jobs: Job[] }).jobs.find(
      (j) => j.targetId === targetId && j.type === type,
    ),
});
