import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * One label of a Kerghan issue. Owns table `issues_labels`
 * (`docs/agents/specs/next-workable-issue/labels.md#storage`). `issueId` is a logical FK to
 * `issues.id` only; the row carries no owner. `name` keeps the display spelling, `nameKey` holds
 * `labelKey(name)` with a binary collation.
 */
@Entity('issues_labels')
@Index('idx_issues_labels_issue_id_name_key', ['issueId', 'nameKey'], { unique: true })
export class IssueLabel {
  @PrimaryGeneratedColumn()
    id!: number;

  @Column({ name: 'issue_id', type: 'int' })
    issueId!: number;

  @Column({ type: 'varchar', length: 255 })
    name!: string;

  @Column({ name: 'name_key', type: 'varchar', length: 512, charset: 'utf8mb4', collation: 'utf8mb4_0900_bin' })
    nameKey!: string;

  @Column({ name: 'created_at', type: 'datetime' })
    createdAt!: Date;
}
