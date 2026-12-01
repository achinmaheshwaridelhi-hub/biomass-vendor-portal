// Registers the offline helper on the website. Inside the Android app the files are already on the phone, so nothing is registered there.
(function () {
  try {
    if (!('serviceWorker' in navigator) || window.Capacitor) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
    navigator.serviceWorker.register('sw.js').catch(function () {});
  } catch (e) {}
})();
