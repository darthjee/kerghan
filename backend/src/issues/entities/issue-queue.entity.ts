import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * A user's named queue of issues. Owns table `issues_queues`
 * (`docs/agents/specs/issue-queues/data-model.md`). `uuid` is the public queue id; `userId` is a
 * logical FK to `auth_users.id`. The unique (`userId`, `name`) index follows the table collation,
 * so names differing only by case or accents collide.
 */
@Entity('issues_queues')
@Index('idx_issues_queues_uuid', ['uuid'], { unique: true })
@Index('idx_issues_queues_user_id_name', ['userId', 'name'], { unique: true })
export class IssueQueue {
  @PrimaryGeneratedColumn()
    id!: number;

  @Column({ type: 'char', length: 36 })
    uuid!: string;

  @Column({ name: 'user_id', type: 'int' })
    userId!: number;

  @Column({ type: 'varchar', length: 100 })
    name!: string;

  @Column({ name: 'created_at', type: 'datetime' })
    createdAt!: Date;

  @Column({ name: 'updated_at', type: 'datetime' })
    updatedAt!: Date;
}
