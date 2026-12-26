// Port of CardParser.kt and NameFixer.fix
const CardParser = (() => {
  const emailRx = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  const webRx = /(https?:\/\/)?www\.[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/\S*)?/i;
  const bareRx = /^(https?:\/\/)?([A-Za-z0-9-]+\.)+(com|net|org|in|co|io|biz|info|edu|gov|us|uk|de|ae|sg)(\.[A-Za-z]{2})?(\/\S*)?$/i;
  const initialRx = /\b[A-Za-z]\./;
  const faxRx = /(fax|\bf\s*[:.\-]?\s*$)/, mobRx = /(mob|cell|\bm\s*[:.\-]?\s*$)/;
  const landRx = /(tel|landline|office|phone|\bo\s*[:.\-]?\s*$|\bt\s*[:.\-]?\s*$|\bp\s*[:.\-]?\s*$)/;
  const fallbackRx = /\b(?:phone|ph|tel|office|resi)\b\s*[:.\-]?\s*(?:\([or]\)\s*)?(\+?\d[\d\s\-().]{6,}\d)/gi;
  const titleRx = /\b(manager|director|ceo|cto|cfo|founder|engineer|president|head|lead|consultant|officer|partner|executive|developer|analyst|assistant|deputy|vice|senior|associate|vp|division|department|specialist|administrator|proprietor|owner|chairman|supervisor|coordinator|chief|secretary)s?\b/i;
  const titleStartRx = /^(dy|gm|dgm|agm|asst|addl)\b\.?/i;
  const legalRx = /\b(ltd|limited|inc|llc|llp|pvt|private|corp|corporation|gmbh|plc)\b/i;
  const addressRx = /\b(road|rd|street|floor|plot|sector|phase|nagar|opposite|opp|near|complex|colony|lane|marg|chowk|taluk|dist|corporate office|regd|registered)\b/i;
  const notTitleRx = /\b(authori[sz]ed|channel|dealer|distributor|your|our|we)\b/i;
  const notNameRx = /\b(authori[sz]ed|auth|integrator|dealer|distributor|channel|certified|iso|panels|engg|controls?|supplies|supply)\b/i;
  const set = s => new Set(s.split(' '));
  const weak = 'technologies technology solutions systems group industries services enterprises associates consultants traders labs infotech software company cement engineering engineers controls automation pumps electricals enterprise trading manufacturing'.split(' ');
  const tagline = set('your you we our us best quality innovative leading trusted excellence perfect delivering empowering making building together that for with to is are');
  const buzz = set('innovative innovation creative integrated complete total smart advanced reliable affordable quality excellence leading trusted premium professional global next future digital powerful perfect best');
  const freeMail = set('gmail yahoo hotmail outlook rediffmail live icloud ymail protonmail');
  const junk = set('pvt ltd limited private industries industry systems group corporation division india manager engineer director sales marketing office works tel fax email mobile website cell phone road street floor plot unit estate service help line company certified iso drive assistant general senior executive officer head bank solutions enterprises technologies services power electrical administrator proprietor partner system integrator authorised authorized auth dealer distributor channel controls control panels engg engineering supplies supply');
  const generic = set('info sales support contact admin mail office enquiry enquiries hr service care marketing accounts customercare');

  const letters = s => s.replace(/[^\p{L}]/gu, '').toLowerCase();
  const vowel = s => /[aeiouy]/i.test(s);
  const stripEnds = w => w.toLowerCase().replace(/^[,.!:]+|[,.!:]+$/g, '');
  const hasWeak = l => weak.some(w => l.toLowerCase().includes(w));
  const plausibleCo = l => letters(l).length >= 4 && vowel(l);

  function brandOf(email, web) {
    const host = web.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('.')[0];
    if (host.length >= 4) return letters(host);
    if (!email) return '';
    const [local, domain] = email.toLowerCase().split('@');
    const h = domain.split('.')[0];
    if (!freeMail.has(h) && h.length >= 4) return letters(h);
    return letters(local).length >= 8 ? letters(local) : '';
  }
  const isBrand = (line, brand) => {
    const l = letters(line);
    return !!brand && l.length >= 4 && (brand.includes(l) || l.includes(brand));
  };

  function companyScore(line) {
    const words = line.split(/\s+/).filter(Boolean), clean = words.map(stripEnds);
    const legal = legalRx.test(line);
    let s = (legal ? 6 : 0) + (hasWeak(line) ? 2 : 0);
    s += words.length <= 4 ? 2 : (words.length >= 7 && !legal ? -4 : -1);
    if (clean.some(w => tagline.has(w))) s -= 4;
    if (/[.!]$/.test(line)) s -= 3;
    if (line.includes(',')) s -= 1;
    if (/\p{L}/u.test(line) && line === line.toUpperCase()) s += 1;
    if (!legal && clean.some(w => buzz.has(w))) s -= 5;
    return s;
  }

  function looksLikeName(words) {
    const real = words.filter(w => letters(w).length >= 3);
    if (!real.length || real.some(w => !vowel(w))) return false;
    return words.filter(w => {
      const n = letters(w).length;
      return (n === 1 || n === 2) && !(n === 1 && (w.endsWith('.') || w.startsWith('.') || /^\p{Lu}/u.test(w)));
    }).length <= 1;
  }

  function phones(lines, text) {
    const lib = libphonenumber, regions = ['IN'];
    const mobiles = [], land = [], faxes = [], unknown = [], seen = new Set();
    const format = n => lib.parsePhoneNumber(n.number).formatInternational() + (n.ext ? ',' + n.ext : '');
    for (const line of lines.flatMap(l => l.split(/\s*[,;]\s*(?=\+?\d)/))) {
      for (const r of regions) {
        let prev = 0;
        for (const m of lib.findPhoneNumbersInText(line, r)) {
          const label = line.substring(prev, m.startsAt).toLowerCase().trim();
          prev = m.endsAt;
          const f = format(m.number);
          if (seen.has(f)) continue;
          seen.add(f);
          const type = m.number.getType();
          if (faxRx.test(label)) faxes.push(f);
          else if (mobRx.test(label) || type === 'MOBILE') mobiles.push(f);
          else if (type === 'FIXED_LINE' || landRx.test(label)) land.push(f);
          else unknown.push(f);
        }
      }
    }
    for (const m of text.matchAll(fallbackRx)) {
      const n = lib.parsePhoneNumberFromString(m[1].trim(), 'IN');
      if (!n || !n.isValid()) continue;
      const f = format(n);
      if (!seen.has(f)) { seen.add(f); land.push(f); }
    }
    const all = mobiles.concat(unknown);
    return {phone: all[0] || '', phone2: all[1] || land[1] || '', landline: land[0] || '', fax: faxes[0] || ''};
  }

  function parse(text) {
    const lines = text.split('\n')
      .map(l => l.trim().replace(/^[|\[\]{}_~*•·\\<>]+|[|\[\]{}_~*•·\\<>]+$/g, '').trim())
      .filter(l => l.length > 1);
    const email = (text.replace(/(?<=\w)_\s+(?=\w)/g, '_').match(emailRx) || [''])[0];
    let website = '';
    for (const l of lines) {
      website = (l.match(webRx) || [''])[0] || (!l.includes('@') && bareRx.test(l) ? l : '');
      if (website) break;
    }
    const brand = brandOf(email, website);
    const rest = lines.filter(l => !emailRx.test(l) && !webRx.test(l) && !bareRx.test(l) &&
      !(addressRx.test(l) && !legalRx.test(l)) && (l.match(/\d/g) || []).length < 6);
    const titles = rest.filter(l => (titleRx.test(l) || titleStartRx.test(l)) &&
      !legalRx.test(l) && !notTitleRx.test(l) && l.split(' ').length <= 8);

    const coLines = rest.filter(l => !titles.includes(l) && !l.trimStart().startsWith('(') && (legalRx.test(l) || hasWeak(l)));
    let brandLines = rest.filter(l => !titles.includes(l) && isBrand(l, brand) && plausibleCo(l));
    brandLines = brandLines.filter(a => !brandLines.some(b => b !== a && letters(b).includes(letters(a)))).slice(0, 3);
    let company = coLines.find(l => legalRx.test(l)) || coLines[0] || brandLines.join(' ');
    if (!company) {
      company = rest.filter(l => !titles.includes(l))
        .map(l => [l, companyScore(l)]).filter(([l, s]) => s >= 3 && plausibleCo(l))
        .sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    }

    const titleAt = rest.map((l, i) => titles.includes(l) ? i : -9).filter(i => i >= 0);
    let name = '', top = -Infinity;
    rest.forEach((l, i) => {
      if (titles.includes(l) || l === company || /[\d,\/@&()]/.test(l)) return;
      const cleaned = l.replace(/[^A-Za-z .'-]/g, '').replace(/\s+/g, ' ').trim();
      const words = cleaned.split(' ').filter(Boolean);
      if (words.length < 2 || words.length > 4 || l.length - cleaned.length > 2) return;
      if (legalRx.test(l) || hasWeak(l) || titleRx.test(l) || notNameRx.test(l) || isBrand(l, brand)) return;
      if (words.map(stripEnds).some(w => buzz.has(w) || tagline.has(w)) || !looksLikeName(words)) return;
      const initial = initialRx.test(cleaned) || words.some(w => /^[A-Z]\.*$/.test(w));
      const near = titleAt.some(t => Math.abs(i - t) <= 2);
      let s = (companyScore(l) < 3 || initial || near) ? 0 : -1;
      if (titleAt.includes(i + 1)) s += 5; else if (titleAt.includes(i - 1)) s += 3; else if (near) s += 1;
      if (words.every(w => /^\p{Lu}/u.test(w) && !/\p{Lu}/u.test(w.slice(1)))) s += 2;
      if (initial) s += 1;
      if (s > top) { top = s; name = cleaned; }
    });

    if (!company) {
      company = rest.find(l => l !== name && !titles.includes(l) && l.split(' ').length <= 5 && plausibleCo(l) &&
        (companyScore(l) >= 0 || legalRx.test(l) || hasWeak(l))) || brand.charAt(0).toUpperCase() + brand.slice(1);
    }
    return {name, title: titles.join(', '), company: company.replace(/[©®™]/g, '').trim(),
      ...phones(lines, text), email, website};
  }

  // ---- NameFixer ----
  const tokens = s => s.split(/\s+/).map(w => w.replace(/^[.,()\-:]+|[.,()\-:]+$/g, '')).filter(Boolean);
  function plausible(s) {
    const t = s.trim(), tk = tokens(t);
    if (!t || /[\d@]/.test(t) || tk.length < 2 || tk.length > 4) return false;
    if (tk.some(w => !/^[\p{L}.]+$/u.test(w) || junk.has(w.toLowerCase()))) return false;
    if (tk.filter(w => w.length === 2).length > 1 || tk.filter(w => w.length === 1).length > 2) return false;
    const longs = tk.filter(w => w.length >= 3);
    return longs.length > 0 && longs.every(vowel);
  }
  function nice(s) {
    const l = s.replace(/[^\p{L}]/gu, ''), recase = l === l.toUpperCase() || l === l.toLowerCase();
    return tokens(s).map(w => w.length === 1 ? w.toUpperCase() : recase ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w).join(' ');
  }
  function lev(a, b) {
    let prev = Array.from({length: b.length + 1}, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j-1] + 1, prev[j-1] + (a[i-1] === b[j-1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  const close = (a, b) => {
    const n = Math.max(a.length, b.length), ok = n >= 7 ? 2 : n >= 5 ? 1 : 0;
    return a === b || (ok > 0 && lev(a, b) <= ok);
  };
  function fixName(card, texts) {
    const lines = [...new Set(texts.flatMap(t => t.split('\n')).map(l => l.trim())
      .filter(l => l && !/[\d@]/.test(l) && !/www/i.test(l))
      .map(l => l.replace(/[^\p{L}\s.]/gu, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean))];
    const co = card.company.toLowerCase(), title = card.title.toLowerCase();
    let parts = card.email ? card.email.split('@')[0].toLowerCase().split(/[._\-+0-9]+/).filter(Boolean) : [];
    if (parts.length !== 2 || parts[0].length < 3 || parts.some(p => generic.has(p) || !/^\p{L}+$/u.test(p) || (p.length >= 3 && co.includes(p)))) parts = null;
    const hit = parts && lines.find(l => plausible(l) && tokens(l).some(w => close(w.toLowerCase(), parts[0])));
    if (hit) return nice(hit);
    if (plausible(card.name)) return card.name.trim();
    if (parts) return nice(parts.join(' '));
    const other = lines.find(l => plausible(l) && !(co && co.includes(l.toLowerCase())) && !(title && title.includes(l.toLowerCase())));
    return other ? nice(other) : '';
  }

  return {parse, fixName};
})();
