import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * The membership of an issue in a queue. Owns table `issues_queue_entries`
 * (`docs/agents/specs/issue-queues/data-model.md`). An entry has no public id; `queueId` and
 * `issueId` are logical FKs. `position` is 1-based and dense per queue after every committed write.
 */
@Entity('issues_queue_entries')
@Index('idx_issues_queue_entries_queue_id_issue_id', ['queueId', 'issueId'], { unique: true })
@Index('idx_issues_queue_entries_queue_id_position', ['queueId', 'position'], { unique: true })
@Index('idx_issues_queue_entries_issue_id', ['issueId'])
export class IssueQueueEntry {
  @PrimaryGeneratedColumn()
    id!: number;

  @Column({ name: 'queue_id', type: 'int' })
    queueId!: number;

  @Column({ name: 'issue_id', type: 'int' })
    issueId!: number;

  @Column({ type: 'int' })
    position!: number;

  @Column({ name: 'created_at', type: 'datetime' })
    createdAt!: Date;
}
