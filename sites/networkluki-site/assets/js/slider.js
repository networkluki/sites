/* networkluki — slider.js
   Small dependency-free slideshow. Without JavaScript the first slide is shown. */
(function () {
  "use strict";

  var hero = document.querySelector(".hero");
  if (!hero) return;

  var slides = Array.prototype.slice.call(hero.querySelectorAll(".slide"));
  var controls = hero.querySelector(".controls");
  var dotsList = hero.querySelector(".dots");
  var prevBtn = hero.querySelector(".ctrl--prev");
  var nextBtn = hero.querySelector(".ctrl--next");
  var pauseBtn = hero.querySelector(".ctrl--pause");
  var current = hero.querySelector(".counter__current");
  var total = hero.querySelector(".counter__total");
  var year = document.getElementById("year");

  if (year) year.textContent = new Date().getFullYear();
  if (slides.length < 2) return;

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var index = 0;
  var userPaused = reduceMotion;          // no autoplay for people who asked for less motion
  var dots = [];

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  // build progress dots
  slides.forEach(function (_, i) {
    var li = document.createElement("li");
    var b = document.createElement("button");
    b.type = "button";
    b.className = "dot";
    b.setAttribute("aria-label", "Go to slide " + (i + 1));
    b.setAttribute("aria-controls", "slides");
    var bar = document.createElement("span");
    bar.className = "dot__bar";
    b.appendChild(bar);
    b.addEventListener("click", function () { go(i); });
    bar.addEventListener("animationend", function () { if (i === index) go(index + 1); });
    li.appendChild(b);
    dotsList.appendChild(li);
    dots.push(b);
  });

  total.textContent = pad(slides.length);
  controls.hidden = false;

  function restart(el) {
    // re-trigger CSS animations on an element that is already active
    el.classList.remove("is-active");
    void el.offsetWidth;
    el.classList.add("is-active");
  }

  function go(i) {
    index = (i + slides.length) % slides.length;
    slides.forEach(function (s, n) {
      var on = n === index;
      s.classList.toggle("is-active", on);
      s.setAttribute("aria-hidden", on ? "false" : "true");
    });
    dots.forEach(function (d, n) {
      d.classList.toggle("is-done", n < index);
      d.classList.remove("is-active");
      if (n === index) d.setAttribute("aria-current", "true");
      else d.removeAttribute("aria-current");
    });
    restart(dots[index]);
    current.textContent = pad(index + 1);
  }

  function setPaused(paused) {
    userPaused = paused;
    hero.classList.toggle("is-paused", paused);
    pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
    pauseBtn.setAttribute("aria-label", paused ? "Play slideshow" : "Pause slideshow");
  }

  prevBtn.addEventListener("click", function () { go(index - 1); });
  nextBtn.addEventListener("click", function () { go(index + 1); });
  pauseBtn.addEventListener("click", function () { setPaused(!userPaused); });

  document.addEventListener("keydown", function (e) {
    if (e.target.closest && e.target.closest("input, textarea")) return;
    if (e.key === "ArrowRight") go(index + 1);
    else if (e.key === "ArrowLeft") go(index - 1);
    else if (e.key === " " && e.target === document.body) { e.preventDefault(); setPaused(!userPaused); }
  });

  // swipe on touch screens
  var x0 = null;
  hero.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  hero.addEventListener("touchend", function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
    x0 = null;
  }, { passive: true });

  // stop the clock while the tab is hidden
  document.addEventListener("visibilitychange", function () {
    hero.classList.toggle("is-paused", document.hidden || userPaused);
  });

  if (reduceMotion) hero.classList.add("is-static");
  setPaused(userPaused);
  go(0);
})();
