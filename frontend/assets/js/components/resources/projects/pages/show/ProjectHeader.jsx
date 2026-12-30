import { useEffect, useMemo, useState } from 'react';
import useRateLimitCountdown from '../../../../common/forms/hooks/useRateLimitCountdown.js';
import ProjectImportController from './ProjectImportController.js';
import ProjectHeaderHelper from './ProjectHeaderHelper.jsx';
import ProjectRefreshController from './ProjectRefreshController.js';

/**
 * Build the effect that reads the import's status and stops polling on cleanup.
 *
 * @param {ProjectImportController} controller - The import's controller.
 * @param {string} projectId - The project's uuid.
 * @param {boolean} hasRepository - Whether the project has a repository.
 * @returns {Function} Effect callback, returning its cleanup.
 */
export function buildImportLoadEffect(controller, projectId, hasRepository) {
  return () => {
    controller.load(projectId, hasRepository);
    return () => controller.dispose();
  };
}

/**
 * The project page's header, with "Refresh project" (T3), the entry to import from GitHub and
 * "Import open issues" with its state.
 *
 * @description A rate-limited refresh (`GITHUB_RATE_LIMITED`) or bulk import shows the shared
 * countdown on its button. The refresh's single re-read timer and the import's status timer are
 * cleared on unmount.
 * @param {{project: object, onImport: Function, onReloadList: Function,
 *   onReloadProject: Function}} props - The project, the callback opening the import modal, and
 *   the callbacks re-reading the list's current page and the project.
 * @returns {React.ReactElement} The rendered header.
 */
export default function ProjectHeader({
  project, onImport, onReloadList, onReloadProject,
}) {
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const countdown = useRateLimitCountdown(error?.retryAfterSeconds);
  const [run, setImport] = useState(null);
  const [starting, setStarting] = useState(false);
  const [importError, setImportError] = useState(null);
  const importCountdown = useRateLimitCountdown(importError?.retryAfterSeconds);

  const projectId = project.id;
  const hasRepository = project.repository !== null;

  const importer = useMemo(() => new ProjectImportController({
    setImport, setStarting, setError: setImportError, onReloadList, onReloadProject,
  }), [onReloadList, onReloadProject]);
  const controller = useMemo(() => new ProjectRefreshController({
    setRefreshing,
    setNotice,
    setError,
    onReloadList,
    onReloadProject,
    onImportState: (view) => importer.adopt(projectId, view),
  }), [onReloadList, onReloadProject, importer, projectId]);

  useEffect(() => () => controller.dispose(), [controller]);
  useEffect(
    () => buildImportLoadEffect(importer, projectId, hasRepository)(),
    [importer, projectId, hasRepository],
  );

  return ProjectHeaderHelper.render(
    {
      project, refreshing, notice, error, countdown, run, starting, importError, importCountdown,
    },
    {
      onImport,
      onRefresh: () => controller.refresh(projectId),
      onImportOpen: () => importer.start(projectId),
    },
  );
}
