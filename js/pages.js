/* Swipe pages and what to show when nobody is touching the screen. */
var Pages = {
  /* dy: finger movement in px, negative = swipe up. dt: how long it took in ms. */
  after: function (current, dy, dt, count) {
    if (Math.abs(dy) < 60 || dt > 1000) { return current; }
    return Math.max(0, Math.min(count - 1, current + (dy < 0 ? 1 : -1)));
  },
  mode: function (idle, delay, night, hasPhotos, nightPhotos) {
    if (idle < delay) { return 'awake'; }
    return night && !(nightPhotos && hasPhotos) ? 'night' : hasPhotos ? 'photos' : 'awake';
  }
};
if (typeof module !== 'undefined') { module.exports = Pages; }
