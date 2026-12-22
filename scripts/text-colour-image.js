'use strict';
// Developer tool: draws docs/text-colour-apca.svg, the picture of the default funding colours with the text colour
// the app picks (by APCA) and the alternative, each with its Lc score and colour code.
//
//   node scripts/text-colour-image.js          writes docs/text-colour-apca.svg
//   node scripts/text-colour-image.js --check  fails if the file on disk is out of date (used by a unit test)
//
// The numbers come from the app's own textColourOn() and apcaContrast() (loaded the way the unit tests load them),
// so the picture cannot drift from what the app does. Run it again after changing the default colours or the method.
const fs = require('fs');
const path = require('path');
const { loadPure } = require('../tests/helpers/load');

const OUT = path.resolve(__dirname, '..', 'docs', 'text-colour-apca.svg');
const DARK = '#111111';
const LIGHT = '#ffffff';
const ROWS = [
  ['B1', 'violet', '#8e44ad'],
  ['B2', 'blue', '#2f80ed'],
  ['B3', 'green', '#27ae60'],
  ['B4', 'yellow', '#f1c40f'],
  ['B5', 'orange', '#e67e22']
];
const WEAKEST = ['Weakest', '', '#00ba6f']; // the colour where black and white score the same, the lowest anywhere
const BAR_W = 270;
const BAR_H = 46;
const PITCH = 58;
const X1 = 150;
const X2 = X1 + BAR_W + 20;
const WIDTH = X2 + BAR_W + 24;

function buildSvg() {
  const M = loadPure();
  const name = (text) => (text === DARK ? 'black' : 'white');

  function bar(x, y, fill, text) {
    const lc = Math.abs(M.apcaContrast(text, fill)).toFixed(0);
    return '<rect x="' + x + '" y="' + y + '" width="' + BAR_W + '" height="' + BAR_H + '" rx="4" fill="' + fill + '" stroke="#000" stroke-opacity=".25"/>' +
      '<text x="' + (x + 12) + '" y="' + (y + 19) + '" font-size="13" fill="' + text + '"><tspan font-weight="700">F7</tspan> Payment adapter</text>' +
      '<text x="' + (x + 12) + '" y="' + (y + 36) + '" font-size="12" fill="' + text + '">' + name(text) + ' text on ' + fill + ', Lc ' + lc + '</text>';
  }
  function row(y, label, sub, hex) {
    const picked = M.textColourOn(hex);
    const other = picked === DARK ? LIGHT : DARK;
    return '<text x="24" y="' + (y + 19) + '" font-size="13" font-weight="700" fill="#1f2933">' + label + (sub ? ' ' + sub : '') + '</text>' +
      '<text x="24" y="' + (y + 37) + '" font-size="12" fill="#52606d" font-family="Consolas, \'Courier New\', monospace">' + hex + '</text>' +
      bar(X1, y, hex, picked) + bar(X2, y, hex, other);
  }

  let body = '<text x="' + X1 + '" y="30" font-size="13" font-weight="700" fill="#1f2933">Chosen by APCA</text>' +
    '<text x="' + X1 + '" y="46" font-size="12" fill="#52606d">what the app draws</text>' +
    '<text x="' + X2 + '" y="30" font-size="13" font-weight="700" fill="#1f2933">The alternative</text>' +
    '<text x="' + X2 + '" y="46" font-size="12" fill="#52606d">the other text colour</text>';
  ROWS.forEach((r, i) => { body += row(64 + i * PITCH, r[0], r[1], r[2]); });
  const sepY = 64 + ROWS.length * PITCH + 4;
  body += '<line x1="24" y1="' + sepY + '" x2="' + (X2 + BAR_W) + '" y2="' + sepY + '" stroke="#9aa5b1" stroke-dasharray="4 4"/>';
  body += row(sepY + 14, WEAKEST[0], WEAKEST[1], WEAKEST[2]);
  const height = sepY + 14 + PITCH + 36;

  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + WIDTH + '" height="' + height + '" viewBox="0 0 ' + WIDTH + ' ' + height +
    '" font-family="\'Segoe UI\', Arial, sans-serif" role="img">\n' +
    '<title>Text colour on the default funding colours, chosen by APCA</title>\n' +
    '<desc>Each default funding colour and the weakest case, drawn as a feature bar with the text colour the app picks and with the other choice, each with its colour code and APCA Lc score.</desc>\n' +
    '<rect width="100%" height="100%" fill="#ffffff"/>\n' + body + '\n' +
    '<text x="24" y="' + (height - 26) + '" font-size="11" fill="#52606d">Lc = APCA lightness contrast (apca-w3 0.1.9): about 60 suits body text, 75 small text.</text>\n' +
    '<text x="24" y="' + (height - 10) + '" font-size="11" fill="#52606d">Black text is ' + DARK + ', white is ' + LIGHT + '. Made by scripts/text-colour-image.js.</text>\n' +
    '</svg>\n';
}

if (require.main === module) {
  const svg = buildSvg();
  if (process.argv.includes('--check')) {
    const onDisk = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (onDisk !== svg) { console.error('docs/text-colour-apca.svg is out of date: run node scripts/text-colour-image.js'); process.exit(1); }
    console.log('docs/text-colour-apca.svg is up to date');
  } else {
    fs.writeFileSync(OUT, svg);
    console.log('wrote ' + path.relative(process.cwd(), OUT) + ' (' + svg.length + ' bytes)');
  }
}

module.exports = { buildSvg, OUT };
