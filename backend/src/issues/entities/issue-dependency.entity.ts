import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * A directed "blocked by" edge between two Kerghan issues: `blockedIssueId` is blocked by
 * `blockingIssueId`. Owns table `issues_dependencies` (see
 * `docs/agents/modules/issues/data-model.md#issues_dependencies`). Both `blockedIssueId` and
 * `blockingIssueId` are logical FKs to `issues.id` only. There is no stored inverse: "what does
 * issue X block" is always the reverse query (`WHERE blocking_issue_id = X`). `syncedAt` is set
 * once the edge is confirmed pushed to GitHub; `syncFailedReason` is scoped to this edge only and
 * never touches the issue's link `status`.
 */
@Entity('issues_dependencies')
@Index('idx_issues_dependencies_blocked_blocking', ['blockedIssueId', 'blockingIssueId'], { unique: true })
export class IssueDependency {
  @PrimaryGeneratedColumn()
    id!: number;

  @Column({ name: 'blocked_issue_id', type: 'int' })
    blockedIssueId!: number;

  @Column({ name: 'blocking_issue_id', type: 'int' })
    blockingIssueId!: number;

  @Column({ name: 'created_at', type: 'datetime' })
    createdAt!: Date;

  @Column({ name: 'synced_at', type: 'datetime', nullable: true })
    syncedAt!: Date | null;

  @Column({ name: 'sync_failed_reason', type: 'varchar', length: 32, nullable: true })
    syncFailedReason!: string | null;
}
