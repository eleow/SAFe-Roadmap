// Sample roadmap shown on first run, and the starting point for "New empty roadmap". PURE.
// Same content as the prototype's test data (PI 07 to PI 12) so behaviour can be compared side by side.

function sampleRoadmap() {
  return {
    version: SCHEMA_VERSION,
    title: DEFAULT_TITLE,
    pis: [
      { name: 'PI 07', start: '2026-10-01', end: '2027-01-31', sprintWeeks: 2 },
      { name: 'PI 08', start: '2027-02-01', end: '2027-05-31', sprintWeeks: 2 },
      { name: 'PI 09', start: '2027-06-01', end: '2027-09-30', sprintWeeks: 2 },
      { name: 'PI 10', start: '2027-10-01', end: '2028-01-31', sprintWeeks: 2 },
      { name: 'PI 11', start: '2028-02-01', end: '2028-05-31', sprintWeeks: 2 },
      { name: 'PI 12', start: '2028-06-01', end: '2028-09-30', sprintWeeks: 2 }
    ],
    fundingSources: [
      { id: 'FS1', name: 'B1', colour: '#8e44ad' },
      { id: 'FS2', name: 'B2', colour: '#2f80ed' },
      { id: 'FS3', name: 'B3', colour: '#27ae60' },
      { id: 'FS4', name: 'B4', colour: '#f1c40f' },
      { id: 'FS5', name: 'B5', colour: '#e67e22' }
    ],
    epics: [
      { id: 'EP1', jiraKey: 'PORTAL-100', name: 'Customer Portal v2', description: 'Rebuild the customer-facing portal with SSO, dashboards and self-service so customers stop raising support tickets for routine changes.', fundingSourceId: 'FS1', start: '2026-10-01', end: '2027-05-31', status: 'ip' },
      { id: 'EP2', jiraKey: 'PAY-200', name: 'Payments Modernisation', description: 'Replace the legacy payment stack with the new gateway, including refunds and reconciliation.', fundingSourceId: 'FS2', start: '2027-02-01', end: '2027-09-30', status: 'ar' },
      { id: 'EP3', jiraKey: '', name: 'Data Platform', description: 'Central data platform: ingestion, storage and a reporting layer for finance and product.', fundingSourceId: 'FS3', start: '2027-02-01', end: '2028-01-31', status: 'ns' },
      { id: 'EP4', jiraKey: '', name: 'Security Hardening', description: 'Close the findings from the annual penetration test and add SSO.', fundingSourceId: 'FS1', start: '2026-10-01', end: '2027-01-31', status: 'dn' }
    ],
    features: [
      { id: 'F1', jiraKey: '', name: 'SSO login', description: '', type: 'F', fundingSourceId: 'FS1', start: '2026-10-05', end: '2026-12-18', status: 'dn', epicIds: ['EP1', 'EP4'], needBy: null, milestoneId: null },
      { id: 'F2', jiraKey: 'PORTAL-142', name: 'Dashboard widgets', description: 'Configurable widgets on the customer dashboard.\nNeeded for the compliance audit.', type: 'F', fundingSourceId: 'FS1', start: '2027-02-01', end: '2027-04-30', status: 'ip', epicIds: ['EP1'], needBy: '2027-05-14', milestoneId: 'M2' },
      { id: 'F3', jiraKey: '', name: 'Self-service profile', description: '', type: 'F', fundingSourceId: 'FS2', start: '2027-03-01', end: '2027-05-28', status: 'ns', epicIds: ['EP1'], needBy: null, milestoneId: null },
      { id: 'T1', jiraKey: 'PLAT-17', name: 'CI/CD pipeline upgrade', description: 'Move build and release to the new pipeline with automated rollback.', type: 'T', fundingSourceId: 'FS3', start: '2026-10-12', end: '2027-01-29', status: 'ip', epicIds: ['EP2', 'EP3'], needBy: null, milestoneId: null },
      { id: 'F5', jiraKey: 'PAY-231', name: 'Payment gateway adapter', description: '', type: 'F', fundingSourceId: 'FS2', start: '2027-02-08', end: '2027-05-28', status: 'ar', epicIds: ['EP2'], needBy: '2027-05-14', milestoneId: 'M2' },
      { id: 'F6', jiraKey: '', name: 'Refunds & reconciliation', description: '', type: 'F', fundingSourceId: 'FS2', start: '2027-06-07', end: '2027-09-10', status: 'ns', epicIds: ['EP2'], needBy: '2027-09-17', milestoneId: 'M3' },
      { id: 'F7', jiraKey: '', name: 'Pen-test fixes', description: '', type: 'F', fundingSourceId: 'FS4', start: '2026-10-05', end: '2027-01-15', status: 'dn', epicIds: ['EP4'], needBy: '2027-01-22', milestoneId: 'M1' },
      { id: 'T2', jiraKey: '', name: 'Data lake ingestion', description: '', type: 'T', fundingSourceId: 'FS3', start: '2027-02-08', end: '2027-05-28', status: 'ip', epicIds: ['EP3'], needBy: null, milestoneId: null },
      { id: 'F9', jiraKey: '', name: 'Reporting layer', description: '', type: 'F', fundingSourceId: 'FS3', start: '2027-06-07', end: '2027-09-24', status: 'ns', epicIds: ['EP3', 'EP2'], needBy: null, milestoneId: null },
      { id: 'F10', jiraKey: '', name: 'Data migration (off-sprint)', description: '', type: 'F', fundingSourceId: 'FS5', start: '2026-11-04', end: '2026-12-09', status: 'ns', epicIds: ['EP3'], needBy: null, milestoneId: null }
    ],
    milestones: [
      { id: 'M1', jiraKey: '', name: 'Beta launch', description: 'Closed beta opens to 50 pilot customers.', kind: 'milestone', date: '2027-01-22' },
      { id: 'M2', jiraKey: '', name: 'Compliance audit', description: 'Evidence pack submitted to the compliance auditor.', kind: 'deliverable', date: '2027-05-14' },
      { id: 'M3', jiraKey: '', name: 'Go-live', description: 'Production go-live of the new portal and payments.', kind: 'milestone', date: '2027-09-17' }
    ]
  };
}

// A blank roadmap: one PI starting on the given date (3 months of ~13 weeks) and one funding source.
function emptyRoadmap(startIso) {
  var start = isValidIsoDate(startIso) ? startIso : '2026-10-01';
  return {
    version: SCHEMA_VERSION,
    title: DEFAULT_TITLE,
    pis: [{ name: 'PI 1', start: start, end: addDays(start, 90), sprintWeeks: DEFAULT_SPRINT_WEEKS }],
    fundingSources: [{ id: 'FS1', name: 'B1', colour: '#8e44ad' }],
    epics: [], features: [], milestones: []
  };
}
