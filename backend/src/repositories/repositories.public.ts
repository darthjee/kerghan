/**
 * The Repositories module's public DTO and type entry point: the only file besides `RepositoriesService`
 * and `RepositoriesModule` that other modules (Issues) import from Repositories. It re-exports
 * the repo-ref DTO and its mapper (and the full-name format, so the ref rules stay in one place) and the lookup types — never an entity, a
 * store or a sync class.
 */
export { FULL_NAME_FORMAT, RepoRefDto, toRepoRef } from './dto/repo-ref.dto.js';
export type { ProjectRepositoryLookup, RepoRef, RepositoryRename, RepositorySummary } from './types/repositories-api.types.js';
