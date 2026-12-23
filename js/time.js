/* Clock, date and night logic. */
var Time = (function () {
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function two(n) { return (n < 10 ? '0' : '') + n; }
  return {
    clock: function (d) { return two(d.getHours()) + ':' + two(d.getMinutes()); },
    longDate: function (d) { return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; },
    shortDay: function (d) { return DAYS[d.getDay()].slice(0, 3); },
    isoDate: function (d) { return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); },
    isNight: function (d, start, end) {
      var h = d.getHours();
      return start <= end ? h >= start && h < end : h >= start || h < end;
    }
  };
}());
if (typeof module !== 'undefined') { module.exports = Time; }
