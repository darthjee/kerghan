import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** The stored states of an import run. */
export type ImportState = 'running' | 'done' | 'failed';

/**
 * The state of a project's bulk import, one row per project. Owns table `issues_imports` (see
 * `docs/agents/modules/issues/data-model.md#issues_imports`). `projectId` is a logical FK only.
 */
@Entity('issues_imports')
@Index('idx_issues_imports_project_id', ['projectId'], { unique: true })
export class IssueImport {
  @PrimaryGeneratedColumn()
    id!: number;

  @Column({ name: 'project_id', type: 'int' })
    projectId!: number;

  @Column({ type: 'varchar', length: 16 })
    state!: ImportState;

  @Column({ type: 'int', default: 0 })
    imported!: number;

  @Column({ type: 'int', default: 0 })
    skipped!: number;

  @Column({ name: 'cap_reached', type: 'boolean', default: false })
    capReached!: boolean;

  @Column({ name: 'failure_reason', type: 'varchar', length: 32, nullable: true })
    failureReason!: string | null;

  @Column({ name: 'retry_at', type: 'datetime', nullable: true })
    retryAt!: Date | null;

  @Column({ name: 'started_at', type: 'datetime' })
    startedAt!: Date;

  @Column({ name: 'finished_at', type: 'datetime', nullable: true })
    finishedAt!: Date | null;

  @Column({ name: 'heartbeat_at', type: 'datetime' })
    heartbeatAt!: Date;

  /** Set by the one job working on the run; cleared by each new start. */
  @Column({ name: 'claimed_at', type: 'datetime', nullable: true })
    claimedAt!: Date | null;
}
