# Spec: Issue dependencies ("blocked by")

- **Status:** Ready
- **Origin:** #739
- **Folded by:** #742

## Goal

Let a Kerghan issue declare that it is blocked by another Kerghan issue, mirroring GitHub's own
issue-dependencies relationship, and keep that relationship synced with GitHub for issues linked
on both sides. Part of the [Issues and Projects module](../../modules/issues.md).

## Parts

- [Data model](model.md)
- [GitHub sync](sync.md)
- [API](api.md)
- [Frontend](frontend.md)

## Fold map

| Part / section | Destination |
| --- | --- |
| hub: Goal | `drop` |
| `model.md` | `docs/agents/modules/issues/data-model.md` |
| `sync.md` | `docs/agents/modules/issues/sync.md` |
| `api.md` | `docs/agents/backend/routes/issues.md` and its pages (note: new routes and error codes) |
| `frontend.md` | `docs/agents/modules/issues/frontend.md` and its pages |
