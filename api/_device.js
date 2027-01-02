// Reads the kind of device and browser from the text every browser sends with a request.
export function deviceOf(agent = '') {
  const ua = String(agent);
  const has = (pattern) => pattern.test(ua);
  const os = has(/iPhone|iPad|iPod/) ? 'iPhone / iPad' : has(/Android/) ? 'Android' : has(/Windows/) ? 'Windows' : has(/Mac OS X/) ? 'Mac' : has(/CrOS/) ? 'Chromebook' : has(/Linux/) ? 'Linux' : 'Other';
  const type = has(/iPad|Tablet/) || (os === 'Android' && !has(/Mobi/)) ? 'Tablet' : has(/Mobi|iPhone|iPod/) ? 'Mobile' : 'Computer';
  // Order matters: most browsers also call themselves Chrome or Safari.
  const browser = has(/; wv\)|Instagram|FBAN|FBAV|WhatsApp/) ? 'Inside another app'
    : has(/Edg(A|iOS)?\//) ? 'Edge'
    : has(/SamsungBrowser/) ? 'Samsung Internet'
    : has(/OPR\/|OPiOS/) ? 'Opera'
    : has(/MiuiBrowser/) ? 'Mi Browser'
    : has(/Firefox|FxiOS/) ? 'Firefox'
    : has(/Chrome|CriOS/) ? 'Chrome'
    : has(/Safari/) ? 'Safari'
    : 'Other';
  return { type, os, browser };
}
