'use strict';
// Builds a large, VALID roadmap for the large-data checks (unit test and Playwright spec share it, so both
// measure the same thing). Spreads items over every PI, uses every funding source, long names and descriptions,
// need-by dates with linked milestones, and a mix of features and technical enablers.
//   makeBigRoadmap(features) -> a roadmap object with about features * 1.15 items (600 features give 690) in total
const { sample } = require('./fixtures');
const { M } = require('./fixtures');

function makeBigRoadmap(featureCount) {
  const d = sample();
  const pis = d.pis;
  const epicCount = Math.max(10, Math.floor(featureCount / 12));
  const milestoneCount = Math.max(10, Math.floor(featureCount / 15));
  d.title = 'Large roadmap (' + featureCount + ' features)';
  d.epics = [];
  d.features = [];
  d.milestones = [];
  for (let i = 0; i < epicCount; i++) {
    const pi = pis[i % pis.length];
    d.epics.push({
      id: 'EP' + (i + 1), jiraKey: '', name: 'Epic ' + (i + 1) + ' with a fairly long descriptive name',
      description: '', fundingSourceId: d.fundingSources[i % d.fundingSources.length].id,
      start: pi.start, end: pi.end, status: 'ip'
    });
  }
  for (let i = 0; i < milestoneCount; i++) {
    const pi = pis[i % pis.length];
    d.milestones.push({
      id: 'M' + (i + 1), jiraKey: '', name: 'Milestone ' + (i + 1), description: '',
      kind: i % 3 ? 'milestone' : 'deliverable', date: M.addDays(pi.start, 19)
    });
  }
  for (let i = 0; i < featureCount; i++) {
    const pi = pis[i % pis.length];
    const start = M.addDays(pi.start, (i * 7) % 90);
    const end = M.addDays(start, 14 + (i % 5) * 7);
    const last = end <= pi.end ? end : pi.end;
    d.features.push({
      id: 'F' + (i + 1), jiraKey: 'PRJ-' + i, name: 'Feature ' + (i + 1) + ' does something fairly descriptive',
      description: 'x'.repeat(200), type: i % 4 ? 'F' : 'T',
      fundingSourceId: d.fundingSources[i % d.fundingSources.length].id,
      start, end: last, status: 'ns', epicIds: ['EP' + (1 + (i % epicCount))],
      needBy: i % 3 ? null : last, milestoneId: i % 3 ? null : 'M' + (1 + (i % milestoneCount))
    });
  }
  return d;
}

module.exports = { makeBigRoadmap };
