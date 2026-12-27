import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * "`childIssueId` is a sub-issue of `parentIssueId`". Owns table `issues_sub_issues` (see
 * `docs/agents/specs/next-workable-issue/sub-issues.md#relationship`). Both ids are logical FKs to
 * `issues.id` only, and `childIssueId` is unique: one parent per issue. `syncedAt` is set once the
 * relationship is confirmed on GitHub; `syncFailedReason` is scoped to this row only and never
 * touches the issue's link `status`.
 */
@Entity('issues_sub_issues')
@Index('idx_issues_sub_issues_child', ['childIssueId'], { unique: true })
@Index('idx_issues_sub_issues_parent', ['parentIssueId'])
export class IssueSubIssue {
  @PrimaryGeneratedColumn()
    id!: number;

  @Column({ name: 'parent_issue_id', type: 'int' })
    parentIssueId!: number;

  @Column({ name: 'child_issue_id', type: 'int' })
    childIssueId!: number;

  @Column({ name: 'created_at', type: 'datetime' })
    createdAt!: Date;

  @Column({ name: 'synced_at', type: 'datetime', nullable: true })
    syncedAt!: Date | null;

  @Column({ name: 'sync_failed_reason', type: 'varchar', length: 32, nullable: true })
    syncFailedReason!: string | null;
}
