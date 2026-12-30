import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * The claim of a Kerghan issue. Owns table `issues_claims`
 * (`docs/agents/specs/next-workable-issue/next-issue.md#claims`). `uuid` is the public claim id;
 * `issueId` is a logical FK to `issues.id` only. A row whose `expiresAt` passed counts as no claim.
 */
@Entity('issues_claims')
@Index('idx_issues_claims_uuid', ['uuid'], { unique: true })
@Index('idx_issues_claims_issue_id', ['issueId'], { unique: true })
export class IssueClaim {
  @PrimaryGeneratedColumn()
    id!: number;

  @Column({ type: 'char', length: 36 })
    uuid!: string;

  @Column({ name: 'issue_id', type: 'int' })
    issueId!: number;

  @Column({ name: 'expires_at', type: 'datetime' })
    expiresAt!: Date;

  @Column({ name: 'created_at', type: 'datetime' })
    createdAt!: Date;
}
