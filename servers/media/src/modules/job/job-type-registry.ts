import { JobType } from './enums'

/**
 * Everything the queue machinery needs to know about a job type that the job type itself
 * cannot say.
 */
export interface JobTypeDescriptor {
  // How many of the job's tasks may be in flight at once (better-queue's `concurrent`)
  taskConcurrency: number

  /*
   * Whether a job of this type that a shutdown left RUNNING is pushed back onto the job queue
   * at boot. Only work that can be re-derived and re-run without consequence qualifies.
   */
  resumable: boolean
}

export const jobTypeDefaults: JobTypeDescriptor = {
  taskConcurrency: 1,
  resumable: false,
}

/*
 * One registration point per job type. Types are absent until they need something other than
 * the defaults, which is why the four types that ship today are not here: they run their tasks
 * one at a time and are never resumed.
 */
export const jobTypeDescriptors: Partial<Record<JobType, Partial<JobTypeDescriptor>>> = {}

/**
 * Resolve a job type's descriptor, filling in whatever its registration left out.
 */
export function getJobTypeDescriptor(type: JobType): JobTypeDescriptor {
  return { ...jobTypeDefaults, ...jobTypeDescriptors[type] }
}

/**
 * How many tasks of a job of this type may run at the same time.
 */
export function getTaskConcurrency(type: JobType): number {
  return getJobTypeDescriptor(type).taskConcurrency
}

/**
 * Whether a job of this type is resumed after a crash.
 */
export function isJobTypeResumable(type: JobType): boolean {
  return getJobTypeDescriptor(type).resumable
}

/**
 * Every job type that is resumed after a crash.
 */
export function getResumableJobTypes(): JobType[] {
  return Object.values(JobType).filter(isJobTypeResumable)
}
