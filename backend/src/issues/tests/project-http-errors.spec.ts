import { ErrorCodes } from '../../core/error-codes.js';
import { repositoryNotFound as addRepositoryNotFound } from '../../repositories/repositories-http-errors.js';
import {
  projectHasLinks,
  projectHasNoRepository,
  projectNameTaken,
  projectNotFound,
  projectRepositoryChanged,
  projectRepositoryNotAdded,
  projectRepositoryTaken,
  projectRepositoryUnavailable,
  projectsLimitReached,
  repositoryNotFound,
} from '../project-http-errors.js';

describe('project-http-errors', () => {
  it.each([
    ['projectNotFound', projectNotFound(), 'Project not found'],
    ['repositoryNotFound', repositoryNotFound(), 'Repository not found'],
  ])('%s is a plain 404 with the category message', (_name, error, message) => {
    expect(error.getStatus()).toBe(404);
    expect(error.getResponse()).toEqual(expect.objectContaining({ message }));
  });

  it('answers the repository 404 byte for byte like Add', () => {
    expect(repositoryNotFound().getResponse()).toEqual(addRepositoryNotFound().getResponse());
  });

  it.each([
    ['projectsLimitReached', projectsLimitReached(), ErrorCodes.PROJECTS_LIMIT_REACHED, 'You reached the maximum number of projects'],
    ['projectNameTaken', projectNameTaken(), ErrorCodes.PROJECT_NAME_TAKEN, 'A project with this name already exists'],
    ['projectRepositoryNotAdded', projectRepositoryNotAdded(), ErrorCodes.PROJECT_REPOSITORY_NOT_ADDED, 'Add this repository first'],
  ])('%s is a 409 with its code and message and no meta', (_name, error, code, message) => {
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toEqual({ code, message });
  });

  it('projectRepositoryTaken carries the existing project id as meta.projectId', () => {
    const error = projectRepositoryTaken('3f0c1f8e-0000-4000-8000-000000000001');

    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toEqual({
      code: ErrorCodes.PROJECT_REPOSITORY_TAKEN,
      message: 'This repository already has a project',
      meta: { projectId: '3f0c1f8e-0000-4000-8000-000000000001' },
    });
  });

  it('projectHasLinks carries the link count as meta.linkCount', () => {
    const error = projectHasLinks(3);

    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toEqual({
      code: ErrorCodes.PROJECT_HAS_LINKS,
      message: "Unlink the project's issues before changing its repository",
      meta: { linkCount: 3 },
    });
  });

  it.each([
    ['projectHasNoRepository', projectHasNoRepository(), ErrorCodes.PROJECT_HAS_NO_REPOSITORY, 'This project has no repository'],
    [
      'projectRepositoryUnavailable',
      projectRepositoryUnavailable(),
      ErrorCodes.PROJECT_REPOSITORY_UNAVAILABLE,
      "The project's repository is unavailable",
    ],
    [
      'projectRepositoryChanged',
      projectRepositoryChanged(),
      ErrorCodes.PROJECT_REPOSITORY_CHANGED,
      "The project's repository changed; try again",
    ],
  ])('%s is a 409 with its code and message and no meta', (_name, error, code, message) => {
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toEqual({ code, message });
  });
});
