// Shared constants. PURE: no DOM, no browser globals.

var SCHEMA_VERSION = 1;
var DEFAULT_TITLE = 'SAFe Roadmap';

var STATUS_CODES = ['ns', 'ip', 'dn', 'ar'];
var STATUS_LABELS = { ns: 'Not started', ip: 'In progress', dn: 'Done', ar: 'At risk' };
var FEATURE_TYPES = ['F', 'T']; // F = feature, T = technical enabler
var MILESTONE_KINDS = ['milestone', 'deliverable'];
var DRAG_MODES = ['move', 'resize-start', 'resize-end'];

// Item IDs: 1 to 30 letters, digits, dots, dashes or underscores. Unique across ALL item types, ignoring case.
var ID_PATTERN = /^[A-Za-z0-9._-]{1,30}$/;
// Prefix used when the tool suggests a new ID, by item kind (features and enablers share the ID space).
var ID_PREFIX = { epic: 'EP', F: 'F', T: 'T', milestone: 'M' };

var MAX_TITLE_LENGTH = 120;
var MAX_NAME_LENGTH = 200;
var MAX_DESCRIPTION_LENGTH = 5000;
var MAX_IMPORT_CHARS = 10000000; // import refuses files larger than this
var MAX_JIRA_KEY_LENGTH = 40;
var DEFAULT_SPRINT_WEEKS = 2;
var MIN_SPRINT_WEEKS = 1;
var MAX_SPRINT_WEEKS = 6;
var MIN_DATE = '2000-01-01';
var MAX_DATE = '2099-12-31';
var MAX_ERRORS = 25; // validation stops listing problems after this many
