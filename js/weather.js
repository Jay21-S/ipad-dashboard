/* Ealing weather from Open-Meteo. */
var Weather = (function () {
  var CODES = {
    0: ['Clear', 'clear'], 1: ['Mostly clear', 'partly'], 2: ['Partly cloudy', 'partly'], 3: ['Cloudy', 'cloud'],
    45: ['Fog', 'fog'], 48: ['Freezing fog', 'fog'], 51: ['Light drizzle', 'drizzle'], 53: ['Drizzle', 'drizzle'], 55: ['Heavy drizzle', 'drizzle'],
    56: ['Freezing drizzle', 'rain'], 57: ['Freezing drizzle', 'rain'], 61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'],
    66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'], 71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'],
    77: ['Snow grains', 'snow'], 80: ['Light showers', 'rain'], 81: ['Showers', 'rain'], 82: ['Heavy showers', 'rain'],
    85: ['Snow showers', 'snow'], 86: ['Heavy snow showers', 'snow'], 95: ['Thunderstorm', 'storm'], 96: ['Thunder and hail', 'storm'], 99: ['Thunder and hail', 'storm']
  };
  function number(v) { if (typeof v !== 'number' || !isFinite(v)) { throw new Error('missing weather value'); } return Math.round(v); }
  function minutes(text) { return +text.slice(11, 13) * 60 + +text.slice(14, 16); }
  function rows(block, names, make) {
    var i, n, out = [];
    if (!block || !block.time || !block.time.length) { throw new Error('missing forecast'); }
    n = block.time.length;
    for (i = 0; i < names.length; i++) { if (!block[names[i]] || block[names[i]].length !== n) { throw new Error('uneven forecast'); } }
    for (i = 0; i < n; i++) { out.push(make(block, i)); }
    return out;
  }
  return {
    URL: 'https://api.open-meteo.com/v1/forecast?latitude=51.51&longitude=-0.30&current=temperature_2m,weather_code,is_day' +
      '&hourly=temperature_2m,precipitation_probability,weather_code,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=Europe%2FLondon&forecast_days=7',
    /* Safari 9 reads a time without a zone as UTC, so take it apart by hand. */
    localTime: function (text) {
      var p = text.split(/[-T:]/);
      return new Date(+p[0], +p[1] - 1, +p[2], +(p[3] || 0), +(p[4] || 0));
    },
    describe: function (code) { var c = CODES[code] || ['Mixed', 'cloud']; return { text: c[0], icon: c[1] }; },
    icon: function (code, day) {
      var name = this.describe(code).icon;
      return day ? name : name === 'clear' ? 'moon' : name === 'partly' ? 'partlynight' : name;
    },
    parse: function (j) {
      if (!j || !j.current) { throw new Error('missing current weather'); }
      return {
        now: { temp: number(j.current.temperature_2m), code: number(j.current.weather_code), day: j.current.is_day !== 0 },
        hours: rows(j.hourly, ['temperature_2m', 'precipitation_probability', 'weather_code', 'is_day'], function (b, i) {
          return { time: b.time[i], temp: number(b.temperature_2m[i]), rain: b.precipitation_probability[i] || 0, code: b.weather_code[i], day: b.is_day[i] !== 0 };
        }),
        days: rows(j.daily, ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max', 'sunrise', 'sunset'], function (b, i) {
          return { date: b.time[i], code: b.weather_code[i], max: number(b.temperature_2m_max[i]), min: number(b.temperature_2m_min[i]), rain: b.precipitation_probability_max[i] || 0, rise: minutes(b.sunrise[i]), set: minutes(b.sunset[i]) };
        })
      };
    }
  };
}());
if (typeof module !== 'undefined') { module.exports = Weather; }
