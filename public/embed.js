// Epic Travel: přizpůsobí výšku vloženého zájezdu (<iframe src="https://epictravel.cz/vlozit/...">) jeho obsahu
(function () {
  if (window.__epictravelEmbed) return;
  window.__epictravelEmbed = true;
  var origin = new URL(document.currentScript.src).origin;
  function frames() {
    return [].filter.call(document.querySelectorAll('iframe'), function (f) { return f.src.indexOf(origin + '/vlozit/') === 0; });
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== origin || !e.data || e.data.epictravel !== 'height') return;
    var h = Number(e.data.height);
    if (!(h > 0 && h < 20000)) return;
    frames().forEach(function (f) { if (f.contentWindow === e.source) f.style.height = h + 'px'; });
  });
  // rámeček se mohl načíst dřív než tento skript
  frames().forEach(function (f) { f.contentWindow.postMessage({ epictravel: 'ping' }, '*'); });
})();
