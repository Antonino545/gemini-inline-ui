(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS, PHOTO_BANNER_CSS, PHOTO_BANNER_JS } = T;
  // media.js loads before this file.

  function buildTravelHtml(spec) {
    const serialized = JSON.stringify(spec).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 14px; }
  .tv-shell {
    background: #1b1c1d;
    border: 1px solid #37393b;
    border-radius: 12px;
    padding: 16px;
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .tv-hero {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  .tv-title { font-size: 16px; font-weight: 700; color: #e3e3e3; margin: 0; overflow-wrap: anywhere; }
  .tv-dest { overflow-wrap: anywhere; font-size: 13px; color: #c4c7c5; margin-top: 2px; }
  .tv-pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .tv-pill {
    font-size: 12px;
    font-weight: 600;
    color: #c4c7c5;
    background: #282a2c;
    border: 1px solid #37393b;
    border-radius: 999px;
    padding: 3px 10px;
  }
  .tv-pill-accent { color: #e3e3e3; }
  .tv-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
  .tv-tab {
    background: #282a2c;
    color: #c4c7c5;
    border: 1px solid #37393b;
    border-radius: 8px;
    padding: 5px 11px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }
  .tv-tab:hover { background: #37393b; border-color: #8b5cf6; }
  .tv-tab.active { background: rgba(139, 92, 246, 0.24); border-color: #8b5cf6; color: #ede9fe; font-weight: 600; }
  .tv-days { display: flex; flex-direction: column; gap: 14px; }
  .tv-day {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .tv-day-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
  .tv-day-badge {
    font-size: 12px;
    font-weight: 700;
    color: #c4b5fd;
  }
  .tv-day-title { font-size: 14px; font-weight: 600; color: #e3e3e3; flex: 1; min-width: 140px; }
  .tv-day-date { font-size: 12px; color: #9aa0a6; }
  .tv-timeline {
    display: flex;
    flex-direction: column;
    gap: 8px;
    border-left: 2px solid #37393b;
    margin-left: 6px;
    padding-left: 14px;
  }
  .tv-item {
    padding: 4px 0 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .tv-item-top { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .tv-time {
    font-size: 12px;
    font-family: ui-monospace, monospace;
    color: #9aa0a6;
  }
  .tv-item-title { font-size: 13px; font-weight: 600; color: #e3e3e3; flex: 1; min-width: 120px; overflow-wrap: anywhere; }
  .tv-cat {
    font-size: 12px;
    font-weight: 600;
    border-radius: 999px;
    padding: 1px 7px;
  }
  .tv-cat-transport { color: #38bdf8; background: rgba(56, 189, 248, 0.14); }
  .tv-cat-stay { color: #c4b5fd; background: rgba(139, 92, 246, 0.16); }
  .tv-cat-food { color: #fbbf24; background: rgba(251, 191, 36, 0.14); }
  .tv-cat-sight { color: #34d399; background: rgba(52, 211, 153, 0.14); }
  .tv-cat-activity { color: #f472b6; background: rgba(244, 114, 182, 0.14); }
  .tv-meta { display: flex; flex-wrap: wrap; gap: 10px; font-size: 12px; color: #9aa0a6; }
  .tv-meta > span { min-width: 0; overflow-wrap: anywhere; }
  .tv-cost { color: #e3e3e3; font-weight: 600; }
  .tv-note { font-size: 12px; color: #c4c7c5; line-height: 1.45; overflow-wrap: anywhere; }
  .tv-check-list { display: flex; flex-direction: column; gap: 6px; }
  .tv-check-row {
    display: flex;
    align-items: center;
    gap: 10px;
    background: #1b1c1d;
    border: 1px solid #282a2c;
    border-radius: 8px;
    padding: 8px 12px;
    cursor: pointer;
    font-size: 13px;
    color: #e3e3e3;
    text-align: left;
    width: 100%;
  }
  .tv-check-row:hover { border-color: #8b5cf6; }
  .tv-check-row.done { opacity: 0.62; text-decoration: line-through; color: #9aa0a6; }
  .tv-box {
    width: 16px;
    height: 16px;
    border-radius: 8px;
    border: 1.5px solid #4a4d50;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    flex-shrink: 0;
    color: #34d399;
  }
  .tv-check-row.done .tv-box { border-color: #34d399; background: rgba(16, 185, 129, 0.18); }
  .tv-photo { max-width: 320px; margin-top: 4px; }
  ${PHOTO_BANNER_CSS}
  ${T.MEDIA_CSS}
</style>
</head>
<body data-giu-fit>
  <div class="tv-shell" id="travel-root"></div>
  ${PHOTO_BANNER_JS}
  ${T.MEDIA_JS}
  <script>
    (function () {
      var spec = ${serialized};
      var root = document.getElementById('travel-root');
      var saved = (window.giuState && window.giuState.initial) || {};
      var defaultTab = spec.days.length >= 2 ? 'day-0' : 'all';
      var activeTab = typeof saved.tab === 'string' ? saved.tab : defaultTab;
      var checked = Array.isArray(saved.checked) ? saved.checked.slice() : [];

      function save() {
        if (window.giuState && window.giuState.save) {
          window.giuState.save({ tab: activeTab, checked: checked, media: mediaOn });
        }
      }
      var mediaOn = Boolean(saved.media);
      var media = window.giuStartMedia(mediaOn, function () {
        mediaOn = true;
        save();
      });

      // The places of the days on screen, in order; nothing when Gemini gave no coordinates.
      function renderMap(days) {
        var places = [];
        days.forEach(function (d) {
          (d.items || []).forEach(function (it) {
            if (typeof it.lat === 'number') places.push({ lat: it.lat, lng: it.lng, label: it.title, note: [it.time, it.location].filter(Boolean).join(' · '), category: it.type ? it.type.charAt(0).toUpperCase() + it.type.slice(1) : "" });
          });
        });
        if (!places.length) return;
        var box = document.createElement('div');
        bodyEl.appendChild(box);
        media.map(box, { markers: places, route: days.length === 1, height: 280 });
      }

      var hero = document.createElement('div');
      hero.className = 'tv-hero';
      var hLeft = document.createElement('div');
      var titleEl = document.createElement('h2');
      titleEl.className = 'tv-title';
      titleEl.textContent = spec.title || 'Travel Itinerary';
      hLeft.appendChild(titleEl);
      if (spec.destination) {
        var destEl = document.createElement('div');
        destEl.className = 'tv-dest';
        destEl.textContent = spec.destination;
        hLeft.appendChild(destEl);
      }
      hero.appendChild(hLeft);

      var pills = document.createElement('div');
      pills.className = 'tv-pills';
      [spec.duration, spec.travelers].filter(Boolean).forEach(function (txt) {
        var p = document.createElement('span');
        p.className = 'tv-pill';
        p.textContent = txt;
        pills.appendChild(p);
      });
      if (spec.budget) {
        var bp = document.createElement('span');
        bp.className = 'tv-pill tv-pill-accent';
        bp.textContent = 'Budget: ' + spec.budget;
        pills.appendChild(bp);
      }
      hero.appendChild(pills);
      root.appendChild(hero);

      if (spec.image && window.giuRenderBannerPhoto) {
        window.giuRenderBannerPhoto(root, spec.image, spec.destination || spec.title);
      }

      var tabsEl = document.createElement('div');
      tabsEl.className = 'tv-tabs';
      root.appendChild(tabsEl);

      var bodyEl = document.createElement('div');
      bodyEl.className = 'tv-days';
      root.appendChild(bodyEl);

      function makeTab(id, label) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tv-tab' + (activeTab === id ? ' active' : '');
        btn.textContent = label;
        btn.addEventListener('click', function () {
          activeTab = id;
          save();
          render();
        });
        return btn;
      }

      function renderDayCard(dayObj) {
        var card = document.createElement('div');
        card.className = 'tv-day';

        var head = document.createElement('div');
        head.className = 'tv-day-head';
        var badge = document.createElement('span');
        badge.className = 'tv-day-badge';
        badge.textContent = 'Day ' + dayObj.day;
        head.appendChild(badge);
        if (dayObj.title) {
          var dt = document.createElement('div');
          dt.className = 'tv-day-title';
          dt.textContent = dayObj.title;
          head.appendChild(dt);
        }
        if (dayObj.date) {
          var dd = document.createElement('span');
          dd.className = 'tv-day-date';
          dd.textContent = dayObj.date;
          head.appendChild(dd);
        }
        card.appendChild(head);

        var line = document.createElement('div');
        line.className = 'tv-timeline';
        (dayObj.items || []).forEach(function (it) {
          var row = document.createElement('div');
          row.className = 'tv-item';

          var top = document.createElement('div');
          top.className = 'tv-item-top';
          if (it.time) {
            var tm = document.createElement('span');
            tm.className = 'tv-time';
            tm.textContent = it.time;
            top.appendChild(tm);
          }
          var ttl = document.createElement('div');
          ttl.className = 'tv-item-title';
          ttl.textContent = it.title;
          top.appendChild(ttl);

          var cat = document.createElement('span');
          cat.className = 'tv-cat tv-cat-' + (it.type || 'activity');
          var kind = it.type || 'activity';
          cat.textContent = kind.charAt(0).toUpperCase() + kind.slice(1);
          top.appendChild(cat);
          row.appendChild(top);

          if (it.location || it.cost) {
            var meta = document.createElement('div');
            meta.className = 'tv-meta';
            if (it.location) {
              var loc = document.createElement('span');
              loc.textContent = it.location;
              meta.appendChild(loc);
            }
            if (it.cost) {
              var cst = document.createElement('span');
              cst.className = 'tv-cost';
              cst.textContent = it.cost;
              meta.appendChild(cst);
            }
            row.appendChild(meta);
          }
          if (it.note) {
            var nt = document.createElement('div');
            nt.className = 'tv-note';
            nt.textContent = it.note;
            row.appendChild(nt);
          }
          if (it.image && window.giuRenderBannerPhoto) {
            window.giuRenderBannerPhoto(row, it.image, it.title);
          }
          if (it.photo && !it.image) {
            var ph = document.createElement('div');
            ph.className = 'tv-photo';
            media.photo(ph, { query: it.photo, alt: it.title });
            row.appendChild(ph);
          }
          line.appendChild(row);
        });
        card.appendChild(line);
        return card;
      }

      function renderChecklist() {
        var card = document.createElement('div');
        card.className = 'tv-day';
        var head = document.createElement('div');
        head.className = 'tv-day-head';
        var doneCount = checked.filter(function (v) { return v; }).length;
        var title = document.createElement('div');
        title.className = 'tv-day-title';
        title.textContent = 'Packing & Documents Checklist (' + doneCount + '/' + spec.checklist.length + ')';
        head.appendChild(title);
        card.appendChild(head);

        var list = document.createElement('div');
        list.className = 'tv-check-list';
        spec.checklist.forEach(function (label, idx) {
          var isDone = Boolean(checked[idx]);
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'tv-check-row' + (isDone ? ' done' : '');
          var box = document.createElement('span');
          box.className = 'tv-box';
          box.textContent = isDone ? '✓' : '';
          var txt = document.createElement('span');
          txt.textContent = label;
          btn.appendChild(box);
          btn.appendChild(txt);
          btn.addEventListener('click', function () {
            checked[idx] = !checked[idx];
            save();
            render();
          });
          list.appendChild(btn);
        });
        card.appendChild(list);
        return card;
      }

      function render() {
        tabsEl.textContent = '';
        tabsEl.appendChild(makeTab('all', 'All Days (' + spec.days.length + ')'));
        spec.days.forEach(function (d, idx) {
          tabsEl.appendChild(makeTab('day-' + idx, 'Day ' + d.day));
        });
        if (spec.checklist && spec.checklist.length > 0) {
          var doneCount = checked.filter(function (v) { return v; }).length;
          tabsEl.appendChild(makeTab('checklist', 'Checklist (' + doneCount + '/' + spec.checklist.length + ')'));
        }

        bodyEl.textContent = '';
        if (activeTab === 'checklist' && spec.checklist && spec.checklist.length > 0) {
          bodyEl.appendChild(renderChecklist());
          return;
        }
        if (activeTab.indexOf('day-') === 0) {
          var di = Number(activeTab.slice(4));
          if (spec.days[di]) {
            renderMap([spec.days[di]]);
            bodyEl.appendChild(renderDayCard(spec.days[di]));
            return;
          }
        }
        renderMap(spec.days);
        spec.days.forEach(function (d) {
          bodyEl.appendChild(renderDayCard(d));
        });
      }

      render();
    })();
  </script>
</body>
</html>`;
  }

  T.buildTravelHtml = buildTravelHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
