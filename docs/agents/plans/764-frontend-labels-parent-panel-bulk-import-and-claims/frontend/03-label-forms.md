# Label editing in the forms

Add a labels input to the new and edit forms: type a name and add it, remove a badge. `labels` is
sent as the full set, only when it changed.

Relies on: [frontend: Labels](../../../specs/next-workable-issue/frontend.md#labels),
[labels: Name comparison](../../../specs/next-workable-issue/labels.md#name-comparison),
[labels: Limits and errors](../../../specs/next-workable-issue/labels.md#limits-and-errors).

## Files to Change

- `frontend/assets/js/utils/labels/labelKey.js` (new): `labelKey` (NFC then `toLowerCase`, as
  `backend/src/core/label-key.ts`) and `sameLabels(first, second)` (order-independent).
- `frontend/assets/js/utils/validation/labelValidators.js` (new): validate a new name against the
  current set: trimmed and not blank, at most 50 code points (`[...name].length`), not `.` or `..`,
  no lone surrogate, no duplicate by `labelKey`, at most 100 labels.
- `issues/pages/form/IssueLabelsFieldHelper.jsx` (new): labelled text input, "Add" button
  (`type="button"`), and badges each with a Remove button (`aria-label` naming the label). Enter in
  the input adds the name and must not submit the form. Field error as for the other fields.
- `issues/pages/form/useIssueForm.js`: `labels` in the fields (start: `issue.labels`, `[]` when
  new), a separate typed-draft state, add and remove handlers.
- `issues/pages/form/IssueFormController.js`: `isDirty` compares label sets; `reloaded` includes
  labels (U10 banner); `create` sends `labels` only when non-empty; `save` takes the loaded baseline
  and sends `labels` only when `!sameLabels`. `[]` is sent when every label was removed.
- `issues/pages/form/IssueFormHelper.jsx`: render the field on both forms.
- Specs: `labelKeySpec.js`, `labelValidatorsSpec.js`, `IssueLabelsFieldHelperSpec.js` (new);
  `IssueFormControllerSpec.js` (unchanged, reordered or case-only set sends no `labels`; cleared
  set sends `[]`), `useIssueFormSpec.js`, `IssueFormHelperSpec.js`.
