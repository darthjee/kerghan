import { ISSUE_ID, PROJECT_ID, QUEUE_ID } from './registered-routes.js';

/** The canary of each piece of user content the sweep runs through the routes. */
export const CONTENT = {
  projectName: 'CANARYcontentPROJECTNAME',
  projectDescription: 'CANARYcontentPROJECTDESCRIPTION',
  issueTitle: 'CANARYcontentISSUETITLE',
  issueBody: 'CANARYcontentISSUEBODY',
  githubTitle: 'CANARYcontentGITHUBTITLE',
  githubBody: 'CANARYcontentGITHUBBODY',
  issueLabel: 'CANARYcontentISSUELABEL',
  githubLabel: 'CANARYcontentGITHUBLABEL',
  owner: 'CANARYcontentOWNER',
  name: 'CANARYcontentREPOSITORYNAME',
  queueName: 'CANARYcontentQUEUENAME',
};

/** Bodies that carry content, per route (the others take none). */
export const CONTENT_BODIES: Record<string, Record<string, unknown>> = {
  '/projects/mine.json': { search: CONTENT.projectName },
  '/issues/search.json': { search: CONTENT.issueTitle },
  '/queues/create.json': { name: `${CONTENT.queueName} new` },
  [`/queues/${QUEUE_ID}/edit.json`]: { name: `${CONTENT.queueName} renamed` },
  '/issues/next.json': {
    repository: `${CONTENT.owner}/${CONTENT.name}`, labels: [CONTENT.issueLabel], priorityLabels: [CONTENT.githubLabel], claim: {},
  },
  '/projects/create.json': { name: `${CONTENT.projectName} new`, description: CONTENT.projectDescription },
  '/projects/from-repository.json': { name: `${CONTENT.projectName} from`, repository: { githubId: 700 } },
  [`/projects/${PROJECT_ID}/edit.json`]: { name: `${CONTENT.projectName} renamed`, description: CONTENT.projectDescription },
  [`/projects/${PROJECT_ID}/repository.json`]: { repository: { githubId: 700 } },
  [`/projects/${PROJECT_ID}/issues.json`]: { search: CONTENT.issueTitle },
  [`/projects/${PROJECT_ID}/issues/create.json`]: { title: CONTENT.issueTitle, body: CONTENT.issueBody, labels: [CONTENT.issueLabel] },
  [`/projects/${PROJECT_ID}/issues/${ISSUE_ID}/edit.json`]: { title: `${CONTENT.issueTitle} edited`, body: CONTENT.issueBody, labels: [CONTENT.issueLabel] },
};
