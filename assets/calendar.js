"use strict";

const firstYear = 2013;
const lastYear = 2028;
const weekdays = ["一", "二", "三", "四", "五", "六", "日"];
const dayMs = 86_400_000;
const chinaDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "numeric", day: "numeric",
});
const elements = Object.fromEntries([
  "calendar", "calendar-layout", "year", "month", "month-picker", "previous",
  "next", "today", "side", "details", "upcoming", "schedule-title", "schedule", "sources",
  "year-selection",
].map(id => [id, document.getElementById(id)]));
const viewButtons = [...document.querySelectorAll("[data-view]")];

function date(year, month, day) {
  return new Date(Date.UTC(year, month - 1, day));
}

function dateKey(value) {
  return value.toISOString().slice(0, 10);
}

function fromKey(key) {
  return new Date(key + "T00:00:00Z");
}

function currentDate() {
  const parts = Object.fromEntries(chinaDate.formatToParts().map(part => [part.type, part.value]));
  return date(+parts.year, +parts.month, +parts.day);
}

function addDays(value, days) {
  return new Date(+value + days * dayMs);
}

function monthOf(value) {
  return value.getUTCMonth() + 1;
}

function weekdayIndex(value) {
  return (value.getUTCDay() + 6) % 7;
}

function shortDate(value) {
  return `${monthOf(value)}月${value.getUTCDate()}日`;
}

function fullDate(value) {
  return `${value.getUTCFullYear()}年${shortDate(value)}`;
}

function dateRange(start, end) {
  const startText = start.getUTCFullYear() === end.getUTCFullYear() ? shortDate(start) : fullDate(start);
  return +start === +end ? startText : `${startText} – ${shortDate(end)}`;
}

function monthDates(year, month) {
  const count = date(year, month + 1, 0).getUTCDate();
  return Array.from({length: count}, (_, index) => date(year, month, index + 1));
}

function limitSelection(value) {
  const year = value.getUTCFullYear();
  return year >= firstYear && year <= lastYear;
}

const holidayRanges = Object.values(holidayNotices).flatMap(notice => notice.ranges)
  .map(([name, start, end, work]) => ({
    name, start: fromKey(start), end: fromKey(end), work: work.map(fromKey),
  }))
  .sort((a, b) => a.start - b.start);
const statuses = new Map();
for (const holiday of holidayRanges) {
  for (let value = holiday.start; value <= holiday.end; value = addDays(value, 1)) {
    statuses.set(dateKey(value), {holiday, type: "off", label: "放假", mark: "休"});
  }
  for (const value of holiday.work) {
    statuses.set(dateKey(value), {holiday, type: "work", label: "补班", mark: "班"});
  }
}

let today = currentDate();
let selected = limitSelection(today) ? today : date(today.getUTCFullYear() < firstYear ? firstYear : lastYear, 1, 1);
let view = "year";
let visibleScheduleYear;
let picked = new Set([dateKey(selected)]);
let rangeAnchor = selected;
let drag = null;
let skipDragClick = false;

elements.year.innerHTML = Array.from({length: lastYear - firstYear + 1}, (_, index) => {
  const year = lastYear - index;
  return `<option value="${year}">${year}年</option>`;
}).join("");
elements.month.innerHTML = Array.from({length: 12}, (_, index) => {
  const month = index + 1;
  return `<option value="${month}">${month}月</option>`;
}).join("");

function dayInfo(value) {
  const solar = Solar.fromYmd(value.getUTCFullYear(), monthOf(value), value.getUTCDate());
  const lunar = solar.getLunar();
  const term = lunar.getJieQi();
  const festivals = [...new Set([...lunar.getFestivals(), ...solar.getFestivals()])];
  const lunarMonth = lunar.getMonthInChinese() + "月";
  const lunarDay = lunar.getDayInChinese();
  return {
    term, festivals, lunarMonth, lunarDay,
    lunarYear: `${lunar.getYearInGanZhi()}${lunar.getYearShengXiao()}年`,
    label: festivals[0] || term || (lunar.getDay() === 1 ? lunarMonth : lunarDay),
  };
}

function renderDay(value, month, annual = false) {
  const key = dateKey(value);
  const info = dayInfo(value);
  const status = statuses.get(key);
  const isToday = +value === +today;
  const active = +value === +selected;
  const weekend = weekdayIndex(value) >= 5;
  const classes = ["day"];
  if (weekend) classes.push("weekend");
  if (monthOf(value) !== month) classes.push("outside");
  if (status) classes.push(status.type + "-day");
  if (isToday) classes.push("is-today");
  if (!annual && active) classes.push("selected");
  const description = [
    fullDate(value), "星期" + weekdays[weekdayIndex(value)], "农历" + info.lunarMonth + info.lunarDay,
    ...info.festivals, info.term,
    status && `${status.holiday.name}${status.label}`,
  ].filter(Boolean).join("，");
  const number = value.getUTCDate();
  const highlight = info.festivals.length ? "festival" : info.term ? "term" : "";
  const content = `
    <span class="day-number">${number}</span>
    <span class="day-label ${highlight}">${info.label}</span>
    ${status ? `<span class="tag ${status.type}" aria-hidden="true">${status.mark}</span>` : ""}
  `;
  return `<button type="button" class="${classes.join(" ")}" data-date="${key}"
    aria-label="${description}" ${isToday ? 'aria-current="date"' : ""}
    ${annual ? `title="${description}"` : `aria-pressed="${active}" tabindex="${active ? 0 : -1}"`}
    ${limitSelection(value) ? "" : "disabled"}>${content}</button>`;
}

const weekHeader = `<div class="week" aria-hidden="true">${weekdays.map(day => `<span>周${day}</span>`).join("")}</div>`;

function renderMonth(year, month) {
  const first = date(year, month, 1);
  const offset = weekdayIndex(first);
  const last = date(year, month + 1, 0).getUTCDate();
  const gridLength = Math.ceil((offset + last) / 7) * 7;
  const days = Array.from({length: gridLength}, (_, i) => renderDay(addDays(first, i - offset), month));
  elements.calendar.innerHTML = `
    ${weekHeader}
    <div class="month-grid" role="group" aria-label="${year}年${month}月">${days.join("")}</div>
  `;
}

function renderYear(year) {
  elements.calendar.innerHTML = `<div class="year-grid">${Array.from({length: 12}, (_, index) => {
    const month = index + 1;
    const days = monthDates(year, month);
    const offset = weekdayIndex(days[0]);
    const trailing = (7 - (offset + days.length) % 7) % 7;
    const blank = '<span class="year-blank" aria-hidden="true"></span>';
    return `<section class="year-month" aria-label="${month}月">
      <h2 class="year-title">${month}月</h2>
      ${weekHeader}
      <div class="year-days">
        ${blank.repeat(offset)}
        ${days.map(value => renderDay(value, month, true)).join("")}
        ${blank.repeat(trailing)}
      </div>
    </section>`;
  }).join("")}</div>`;
  updateAnnualSelection();
}

function updateAnnualSelection() {
  const activeKey = dateKey(selected);
  const keys = [...picked].sort();
  const first = keys[0];
  const last = keys.at(-1);
  const start = first && fromKey(first);
  const end = last && fromKey(last);
  const contiguous = keys.length && keys.length === (end - start) / dayMs + 1;
  for (const button of elements.calendar.querySelectorAll(".year-days .day")) {
    const key = button.dataset.date;
    const isPicked = picked.has(key);
    button.classList.toggle("picked", isPicked);
    button.classList.toggle("selection-end", isPicked && (!contiguous || key === first || key === last));
    const pressed = String(isPicked);
    if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
    const tabIndex = key === activeKey ? 0 : -1;
    if (button.tabIndex !== tabIndex) button.tabIndex = tabIndex;
  }

  let headline = "未选中日期";
  let caption = "";
  if (keys.length === 1) {
    const info = dayInfo(start);
    headline = `${fullDate(start)} · 星期${weekdays[weekdayIndex(start)]}`;
    caption = [`农历${info.lunarMonth}${info.lunarDay}`, ...info.festivals, info.term, statuses.get(first)?.label]
      .filter(Boolean).join(" · ");
  } else if (contiguous) {
    headline = dateRange(start, end);
    caption = `共 ${keys.length} 天`;
  } else if (keys.length > 1) {
    headline = `已选 ${keys.length} 天`;
    caption = keys.slice(0, 4).map(key => shortDate(fromKey(key))).join("、") + (keys.length > 4 ? "等" : "");
  }
  elements["year-selection"].innerHTML = `<strong>${headline}</strong>${caption ? `<p>${caption}</p>` : ""}`;
}

function datesBetween(start, end) {
  const keys = new Set();
  const first = start <= end ? start : end;
  const last = start <= end ? end : start;
  for (let value = first; value <= last; value = addDays(value, 1)) keys.add(dateKey(value));
  return keys;
}

function setAnnualDates(value, keys) {
  selected = value;
  picked = keys;
  updateAnnualSelection();
}

function selectAnnualDate(value, {toggle = false, extend = false} = {}) {
  const key = dateKey(value);
  if (extend) {
    setAnnualDates(value, datesBetween(rangeAnchor, value));
    return;
  }
  rangeAnchor = value;
  const keys = toggle ? new Set(picked) : new Set();
  if (keys.has(key)) keys.delete(key);
  else keys.add(key);
  setAnnualDates(value, keys);
}

function focusDate(value, scroll = false) {
  const button = elements.calendar.querySelector(`.day[data-date="${dateKey(value)}"]`);
  if (!button) return;
  if (scroll) button.scrollIntoView({block: "center"});
  button.focus({preventScroll: true});
}

function renderDetails() {
  const info = dayInfo(selected);
  const status = statuses.get(dateKey(selected));
  const dayName = `星期${weekdays[weekdayIndex(selected)]}`;
  const title = [...info.festivals, info.term, status?.holiday.name]
    .filter(Boolean).filter((item, index, list) => list.indexOf(item) === index).join(" · ");
  const badge = status?.label || (+selected === +today ? "今天" : "");
  elements.details.innerHTML = `
    <div class="detail-eyebrow">
      <span>${selected.getUTCFullYear()} 年 ${monthOf(selected)} 月</span>
      ${badge ? `<span class="detail-status ${status?.type || ""}">${badge}</span>` : ""}
    </div>
    <div class="detail-number">${selected.getUTCDate()}</div>
    <p class="detail-weekday">${dayName}</p>
    <div class="detail-foot">
      <strong>农历${info.lunarMonth}${info.lunarDay}</strong>
      <span>${info.lunarYear}${title ? ` · ${title}` : ""}</span>
    </div>
  `;
}

function renderUpcoming() {
  const holiday = holidayRanges.find(({end}) => end >= today);
  let content = '<p class="empty-text">暂无已公布的后续假期。</p>';
  if (holiday) {
    const remaining = (holiday.start - today) / dayMs;
    const target = remaining > 0 ? holiday.start : today;
    content = `<button class="next-link" type="button" data-date="${dateKey(target)}">
      <span><strong>${holiday.name}</strong><small>${dateRange(holiday.start, holiday.end)}</small></span>
      ${remaining > 0
        ? `<span class="countdown">${remaining}<small>天后</small></span>`
        : '<span class="active-caption">假期进行中</span>'}
    </button>`;
  }
  elements.upcoming.innerHTML = `<h2 id="upcoming-title">最近假期</h2>${content}`;
}

function renderSchedule(year) {
  if (year === visibleScheduleYear) return;
  visibleScheduleYear = year;
  const notice = holidayNotices[year];
  elements["schedule-title"].textContent = `${year} 年放假安排`;
  elements.sources.innerHTML = (notice?.sources ?? []).map((url, index) => (
    `<a href="${url}" target="_blank" rel="noopener noreferrer">${notice.sourceLabels?.[index] ?? `查看原文${index ? " " + (index + 1) : ""}`}</a>`
  )).join("");
  if (!notice) {
    elements.schedule.innerHTML = '<p class="schedule-empty">暂无该年度的放假调休安排。</p>';
    return;
  }
  const rows = notice.ranges.map(([name, startKey, endKey, work]) => {
    const start = fromKey(startKey);
    const end = fromKey(endKey);
    const makeup = work.map(key => {
      const value = fromKey(key);
      return `<button class="day-link" type="button" data-date="${key}">${shortDate(value)}（周${weekdays[weekdayIndex(value)]}）</button>`;
    }).join("、");
    return `<tr>
      <th scope="row">${name}</th>
      <td><button class="day-link" type="button" data-date="${startKey}">${dateRange(start, end)}</button></td>
      <td>${makeup || '<span class="none">无</span>'}</td>
      <td><span class="duration">${(end - start) / dayMs + 1} 天</span></td>
    </tr>`;
  }).join("");
  elements.schedule.innerHTML = `<div class="table-scroll">
    <table class="schedule-table" aria-labelledby="schedule-title">
      <thead><tr><th scope="col">节日</th><th scope="col">放假时间</th><th scope="col">补班日期</th><th scope="col">天数</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

function render() {
  const year = selected.getUTCFullYear();
  const month = monthOf(selected);
  const annual = view === "year";
  elements.year.value = year;
  elements.month.value = month;
  elements["month-picker"].hidden = annual;
  elements["year-selection"].hidden = !annual;
  elements.side.hidden = annual;
  elements["calendar-layout"].classList.toggle("year-view", annual);
  elements.previous.setAttribute("aria-label", annual ? "上一年" : "上个月");
  elements.next.setAttribute("aria-label", annual ? "下一年" : "下个月");
  elements.previous.disabled = year === firstYear && (annual || month === 1);
  elements.next.disabled = year === lastYear && (annual || month === 12);
  for (const button of viewButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }
  if (annual) {
    renderYear(year);
  } else {
    renderMonth(year, month);
    renderDetails();
  }
  renderSchedule(year);
}

function navigate(year, month) {
  const last = date(year, month + 1, 0).getUTCDate();
  selectDate(date(year, month, Math.min(last, selected.getUTCDate())));
}

function step(direction) {
  const year = selected.getUTCFullYear();
  const month = monthOf(selected);
  if (view === "year") navigate(year + direction, month);
  else navigate(year, month + direction);
}

function selectDate(value, focus = false) {
  if (!limitSelection(value)) return;
  const sameYear = value.getUTCFullYear() === selected.getUTCFullYear();
  selected = value;
  picked = new Set([dateKey(value)]);
  rangeAnchor = value;
  if (view === "year" && sameYear) updateAnnualSelection();
  else render();
  if (focus) focusDate(value, true);
}

for (const button of viewButtons) {
  button.addEventListener("click", () => {
    if (view === button.dataset.view) return;
    view = button.dataset.view;
    render();
  });
}
elements.year.addEventListener("change", () => navigate(Number(elements.year.value), monthOf(selected)));
elements.month.addEventListener("change", () => navigate(selected.getUTCFullYear(), Number(elements.month.value)));
elements.previous.addEventListener("click", () => step(-1));
elements.next.addEventListener("click", () => step(1));
elements.today.addEventListener("click", () => {
  refreshToday();
  selectDate(today, view === "year");
});
for (const area of [elements.schedule, elements.upcoming]) {
  area.addEventListener("click", event => {
    const button = event.target.closest("button[data-date]");
    if (button) selectDate(fromKey(button.dataset.date), true);
  });
}
elements.calendar.addEventListener("click", event => {
  const button = event.target.closest(".day[data-date]");
  if (!button || button.disabled) return;
  const target = fromKey(button.dataset.date);
  if (view === "month") {
    selectDate(target);
    focusDate(target);
    return;
  }
  if (skipDragClick && event.detail > 0) return;
  selectAnnualDate(target, {toggle: event.ctrlKey || event.metaKey, extend: event.shiftKey});
  focusDate(target);
});

elements.calendar.addEventListener("keydown", event => {
  if (!event.target.matches(".day[data-date]")) return;
  if (view === "year" && event.key === "Escape") {
    selectAnnualDate(selected);
    focusDate(selected);
    return;
  }
  const day = fromKey(event.target.dataset.date);
  const movements = {
    ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
    Home: -weekdayIndex(day), End: 6 - weekdayIndex(day),
  };
  if (!Object.hasOwn(movements, event.key)) return;
  event.preventDefault();
  const target = addDays(day, movements[event.key]);
  if (!limitSelection(target)) return;
  if (view === "month") {
    selectDate(target);
  } else if (target.getUTCFullYear() !== selected.getUTCFullYear()) {
    return;
  } else {
    selectAnnualDate(target, {extend: event.shiftKey});
  }
  focusDate(target, true);
});

function updateDraggedRange() {
  const button = document.elementFromPoint(drag.x, drag.y)?.closest(".year-days .day");
  if (button && button.dataset.date !== dateKey(selected)) {
    const target = fromKey(button.dataset.date);
    const range = datesBetween(drag.start, target);
    setAnnualDates(target, drag.additive ? new Set([...drag.previous.picked, ...range]) : range);
  }
}

function scrollWhileDragging() {
  const top = Math.max(0, elements["year-selection"].getBoundingClientRect().bottom);
  const calendar = elements.calendar.getBoundingClientRect();
  const canScrollUp = calendar.top < top;
  const canScrollDown = calendar.bottom > window.innerHeight;
  let direction = 0;
  if (canScrollUp && drag.y < top + 35) direction = -1;
  if (canScrollDown && drag.y > window.innerHeight - 45) direction = 1;
  if (direction) {
    window.scrollBy(0, direction * 12);
    updateDraggedRange();
  }
  drag.frame = requestAnimationFrame(scrollWhileDragging);
}

elements.calendar.addEventListener("pointerdown", event => {
  if (drag || !event.isPrimary || event.button !== 0) return;
  skipDragClick = false;
  const button = event.target.closest(".year-days .day");
  if (!button) return;
  drag = {
    pointerId: event.pointerId, start: fromKey(button.dataset.date),
    startX: event.clientX, startY: event.clientY, moved: false,
    touch: event.pointerType === "touch", started: event.timeStamp,
    additive: event.ctrlKey || event.metaKey, previous: {selected, picked},
  };
  if (event.pointerType !== "touch") button.setPointerCapture(event.pointerId);
});

function isDragMotion(x, y, time) {
  const dx = Math.abs(x - drag.startX);
  const dy = Math.abs(y - drag.startY);
  const canDrag = !drag.touch || dx > dy || time - drag.started >= 250;
  return canDrag && Math.hypot(dx, dy) >= 6;
}

elements.calendar.addEventListener("touchmove", event => {
  const touch = event.touches[0];
  if (!drag?.touch || event.touches.length !== 1 || !event.cancelable) return;
  if (drag.moved || isDragMotion(touch.clientX, touch.clientY, event.timeStamp)) event.preventDefault();
}, {passive: false});

elements.calendar.addEventListener("pointermove", event => {
  if (drag?.pointerId !== event.pointerId) return;
  drag.x = event.clientX;
  drag.y = event.clientY;
  if (!drag.moved) {
    if (!isDragMotion(drag.x, drag.y, event.timeStamp)) return;
    drag.moved = true;
    const keys = drag.additive ? new Set(drag.previous.picked) : new Set();
    keys.add(dateKey(drag.start));
    setAnnualDates(drag.start, keys);
    drag.frame = requestAnimationFrame(scrollWhileDragging);
  }
  updateDraggedRange();
});

function finishDrag(event) {
  if (drag?.pointerId !== event.pointerId) return;
  const {moved, frame, previous, start} = drag;
  if (moved && event.type === "pointerup") {
    drag.x = event.clientX;
    drag.y = event.clientY;
    updateDraggedRange();
  }
  drag = null;
  if (!moved) return;
  cancelAnimationFrame(frame);
  skipDragClick = true;
  if (event.type === "pointerup") rangeAnchor = start;
  else {
    selected = previous.selected;
    picked = previous.picked;
  }
  if (view === "year") updateAnnualSelection();
  if (event.type === "pointerup" && event.pointerType !== "touch") focusDate(selected);
}

for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  elements.calendar.addEventListener(type, finishDrag);
}

function refreshToday() {
  const current = currentDate();
  if (+current === +today || drag) return;
  today = current;
  render();
  renderUpcoming();
}

document.addEventListener("visibilitychange", refreshToday);
setInterval(refreshToday, 60_000);
render();
renderUpcoming();
