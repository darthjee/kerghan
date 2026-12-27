import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { BIGINT_TO_NUMBER } from './issue-github-link.entity.js';

/**
 * A GitHub issue a project's imports leave out, because the user unlinked it. Owns table
 * `issues_import_skips` (see `docs/agents/modules/issues/data-model.md#issues_import_skips`).
 * `id` is never exposed; `projectId` is a logical FK only.
 */
@Entity('issues_import_skips')
@Index('idx_issues_import_skips_project_id_github_issue_id', ['projectId', 'githubIssueId'], { unique: true })
export class IssueImportSkip {
  @PrimaryGeneratedColumn()
    id!: number;

  @Column({ name: 'project_id', type: 'int' })
    projectId!: number;

  @Column({ name: 'github_issue_id', type: 'bigint', transformer: BIGINT_TO_NUMBER })
    githubIssueId!: number;
}
