/* ==========================================================================
   TEGEX Government Solutions — site behavior
   The Mono/Brand switch is controlled by window.TEGEX_CONFIG in index.html.
   Set TEGEX_CONFIG.themeSwitcher to false to remove the control and force
   TEGEX_CONFIG.defaultTheme. No build step is required.
   ========================================================================== */

(function () {
  "use strict";

  var root = document.documentElement;
  var config = Object.assign({
    themeSwitcher: true,
    defaultTheme: "mono",
    showDraftFieldStandards: true
  }, window.TEGEX_CONFIG || {});

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var THEME_KEY = "tegex-theme";
  var themeButtons = Array.prototype.slice.call(document.querySelectorAll("[data-theme-toggle]"));
  var themeLabels = Array.prototype.slice.call(document.querySelectorAll("[data-theme-label]"));
  var metaTheme = document.querySelector('meta[name="theme-color"]');
  var themeTimer = null;

  /* ------------------------------------------------------------------------
     Color theme
     ------------------------------------------------------------------------ */

  function readStoredTheme() {
    try {
      var stored = localStorage.getItem(THEME_KEY);
      return stored === "mono" || stored === "brand" ? stored : null;
    } catch (error) {
      return null;
    }
  }

  function setTheme(theme, persist) {
    var next = theme === "brand" ? "brand" : "mono";
    var isBrand = next === "brand";

    root.setAttribute("data-theme", next);

    themeButtons.forEach(function (button) {
      button.setAttribute("aria-pressed", isBrand ? "true" : "false");
      var label = isBrand ? "Switch to monochrome color theme" : "Switch to brand color theme";
      button.setAttribute("aria-label", label);
      button.setAttribute("title", label);
    });

    themeLabels.forEach(function (label) {
      label.textContent = isBrand ? "Brand" : "Mono";
    });

    if (metaTheme) {
      metaTheme.setAttribute("content", isBrand ? "#0F2447" : "#FFFFFF");
    }

    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (error) {
        /* Storage can be unavailable in private browsing; the theme still changes. */
      }
    }
  }

  if (config.themeSwitcher) {
    var initialTheme = root.getAttribute("data-theme") || readStoredTheme() || config.defaultTheme;
    setTheme(initialTheme, false);

    themeButtons.forEach(function (button) {
      button.hidden = false;
      button.addEventListener("click", function () {
        var next = root.getAttribute("data-theme") === "brand" ? "mono" : "brand";

        if (!reduceMotion.matches) {
          root.classList.add("theme-transition");
          if (themeTimer) window.clearTimeout(themeTimer);
          themeTimer = window.setTimeout(function () {
            root.classList.remove("theme-transition");
          }, 460);
        }

        setTheme(next, true);
      });
    });
  } else {
    setTheme(config.defaultTheme, false);
    themeButtons.forEach(function (button) {
      button.hidden = true;
    });
  }

  /* ------------------------------------------------------------------------
     Draft field-standards section
     ------------------------------------------------------------------------ */

  if (config.showDraftFieldStandards === false) {
    document.querySelectorAll("[data-draft-section]").forEach(function (section) {
      section.hidden = true;
    });
  }

  /* ------------------------------------------------------------------------
     Mobile menu
     ------------------------------------------------------------------------ */

  var menu = document.getElementById("mobile-menu");
  var menuOpen = document.querySelector("[data-menu-open]");
  var menuClose = menu ? menu.querySelector("[data-menu-close]") : null;
  var menuLastFocus = null;

  function openMenu() {
    if (!menu || !menuOpen || menu.open) return;
    menuLastFocus = document.activeElement;
    menuOpen.setAttribute("aria-expanded", "true");
    document.body.classList.add("has-dialog");

    if (typeof menu.showModal === "function") {
      menu.showModal();
    } else {
      menu.setAttribute("open", "");
    }

    if (menuClose) menuClose.focus();
  }

  function closeMenu() {
    if (!menu || !menu.open) return;

    if (typeof menu.close === "function") {
      menu.close();
    } else {
      menu.removeAttribute("open");
    }

    document.body.classList.remove("has-dialog");
    if (menuOpen) menuOpen.setAttribute("aria-expanded", "false");
    if (menuLastFocus && typeof menuLastFocus.focus === "function") menuLastFocus.focus();
  }

  if (menu && menuOpen) {
    menuOpen.addEventListener("click", openMenu);
    if (menuClose) menuClose.addEventListener("click", closeMenu);

    menu.addEventListener("close", function () {
      document.body.classList.remove("has-dialog");
      menuOpen.setAttribute("aria-expanded", "false");
    });

    menu.addEventListener("click", function (event) {
      if (event.target === menu) {
        closeMenu();
        return;
      }

      var link = event.target.closest ? event.target.closest('a[href^="#"]') : null;
      if (link) closeMenu();
    });
  }

  /* ------------------------------------------------------------------------
     Mobile contact sheet
     ------------------------------------------------------------------------ */

  var sheet = document.getElementById("contact-sheet");
  var sheetOpen = document.querySelector("[data-sheet-open]");
  var sheetClose = sheet ? sheet.querySelector("[data-sheet-close]") : null;

  function openSheet() {
    if (!sheet || sheet.open) return;

    if (typeof sheet.showModal === "function") {
      sheet.showModal();
    } else {
      sheet.setAttribute("open", "");
    }

    document.body.classList.add("has-dialog");
    if (sheetClose) sheetClose.focus();
  }

  function closeSheet() {
    if (!sheet || !sheet.open) return;

    if (typeof sheet.close === "function") {
      sheet.close();
    } else {
      sheet.removeAttribute("open");
    }

    document.body.classList.remove("has-dialog");
  }

  if (sheet && sheetOpen) {
    sheetOpen.addEventListener("click", openSheet);
    if (sheetClose) sheetClose.addEventListener("click", closeSheet);

    sheet.addEventListener("close", function () {
      document.body.classList.remove("has-dialog");
    });

    sheet.addEventListener("click", function (event) {
      if (event.target === sheet) closeSheet();
    });
  }

  /* ------------------------------------------------------------------------
     Header state, scroll progress, and mobile CTA
     ------------------------------------------------------------------------ */

  var header = document.getElementById("site-header");
  var progressBar = document.getElementById("progress-bar");
  var mobileCta = document.querySelector("[data-mobile-cta]");
  var scrollTicking = false;

  function updateScroll() {
    var y = window.scrollY || window.pageYOffset || 0;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var ratio = max > 0 ? Math.min(Math.max(y / max, 0), 1) : 0;

    if (header) header.classList.toggle("is-scrolled", y > 12);
    if (progressBar) progressBar.style.transform = "scaleX(" + ratio + ")";
    if (mobileCta) {
      mobileCta.classList.toggle("is-visible", y > Math.min(620, window.innerHeight * 0.75));
    }

    scrollTicking = false;
  }

  function requestScrollUpdate() {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(updateScroll);
  }

  window.addEventListener("scroll", requestScrollUpdate, { passive: true });
  window.addEventListener("resize", requestScrollUpdate, { passive: true });
  updateScroll();

  /* ------------------------------------------------------------------------
     Active section navigation
     ------------------------------------------------------------------------ */

  var navLinks = Array.prototype.slice.call(document.querySelectorAll(".desktop-nav a[data-nav]"));
  var sectionIds = ["home", "capabilities", "about", "careers", "contact"];
  var sections = sectionIds.map(function (id) {
    return document.getElementById(id);
  }).filter(Boolean);
  var activeSection = "home";

  function updateActiveNav(id) {
    if (!id || id === activeSection) return;
    activeSection = id;

    navLinks.forEach(function (link) {
      if (link.getAttribute("data-nav") === id) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  if ("IntersectionObserver" in window && sections.length) {
    var visibility = new Map();

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        visibility.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
      });

      var bestId = null;
      var bestRatio = 0;

      visibility.forEach(function (ratio, id) {
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestId = id;
        }
      });

      if (bestId) updateActiveNav(bestId);
    }, {
      rootMargin: "-35% 0px -55% 0px",
      threshold: [0, 0.05, 0.1, 0.25, 0.5, 0.75, 1]
    });

    sections.forEach(function (section) {
      observer.observe(section);
    });
  }

  /* ------------------------------------------------------------------------
     Hero carousel
     ------------------------------------------------------------------------ */

  var slideshow = document.querySelector("[data-slideshow]");

  if (slideshow) {
    var slides = Array.prototype.slice.call(slideshow.querySelectorAll("[data-slide]"));
    var dots = Array.prototype.slice.call(slideshow.querySelectorAll("[data-slide-to]"));
    var pauseButton = slideshow.querySelector("[data-carousel-pause]");
    var counter = slideshow.querySelector("[data-slide-count]");
    var caption = slideshow.querySelector("[data-slide-caption]");
    var captions = [
      "TEGEX Government Solutions · On post",
      "Administrative services · Program support",
      "Facility services · Maintenance",
      "Security services · Monitoring",
      "U.S. Capitol · Washington, D.C."
    ];
    var slideIndex = 0;
    var timer = null;
    var paused = false;
    var hovered = false;
    var focused = false;
    var INTERVAL = 7000;

    function stopCarousel() {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    }

    function startCarousel() {
      stopCarousel();

      if (paused || hovered || focused || reduceMotion.matches || document.hidden || slides.length < 2) {
        return;
      }

      timer = window.setInterval(function () {
        showSlide(slideIndex + 1);
      }, INTERVAL);
    }

    function showSlide(index) {
      slideIndex = (index + slides.length) % slides.length;

      slides.forEach(function (slide, number) {
        var isActive = number === slideIndex;
        slide.classList.toggle("is-active", isActive);
        slide.setAttribute("aria-hidden", isActive ? "false" : "true");
      });

      dots.forEach(function (dot, number) {
        var isActive = number === slideIndex;
        dot.classList.toggle("is-active", isActive);
        if (isActive) {
          dot.setAttribute("aria-current", "true");
        } else {
          dot.removeAttribute("aria-current");
        }
      });

      if (counter) counter.textContent = "0" + (slideIndex + 1) + " / 0" + slides.length;
      if (caption) caption.textContent = captions[slideIndex] || "";
    }

    function updatePauseButton() {
      if (!pauseButton) return;
      pauseButton.setAttribute("aria-pressed", paused ? "true" : "false");
      pauseButton.setAttribute("aria-label", paused ? "Play slideshow" : "Pause slideshow");
    }

    dots.forEach(function (dot) {
      dot.addEventListener("click", function () {
        showSlide(parseInt(dot.getAttribute("data-slide-to"), 10));
        startCarousel();
      });
    });

    if (pauseButton) {
      pauseButton.addEventListener("click", function () {
        paused = !paused;
        if (!paused) focused = false;
        updatePauseButton();
        startCarousel();
      });
    }

    // Pause on hover for a real mouse only. A tap on a touch screen also fires
    // "mouseenter" with no matching "mouseleave", which froze the slideshow.
    slideshow.addEventListener("pointerenter", function (event) {
      if (event.pointerType !== "mouse") return;
      hovered = true;
      stopCarousel();
    });

    slideshow.addEventListener("pointerleave", function (event) {
      if (event.pointerType !== "mouse") return;
      hovered = false;
      startCarousel();
    });

    slideshow.addEventListener("focusin", function (event) {
      var keyboardFocus = false;
      try {
        keyboardFocus = event.target.matches(":focus-visible");
      } catch (error) {
        keyboardFocus = true;
      }
      if (keyboardFocus) {
        focused = true;
        stopCarousel();
      }
    });

    slideshow.addEventListener("focusout", function (event) {
      if (!slideshow.contains(event.relatedTarget)) {
        focused = false;
        startCarousel();
      }
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        stopCarousel();
      } else {
        startCarousel();
      }
    });

    if (typeof reduceMotion.addEventListener === "function") {
      reduceMotion.addEventListener("change", startCarousel);
    } else if (typeof reduceMotion.addListener === "function") {
      reduceMotion.addListener(startCarousel);
    }

    showSlide(0);
    updatePauseButton();
    startCarousel();
  }

  /* ------------------------------------------------------------------------
     Photo rotator (careers)
     Cross-fades the pictures inside any [data-rotator]. Captions come from
     data-rotator-captions, separated by "|". Stops for reduced motion, on
     mouse hover, and when the tab is hidden.
     ------------------------------------------------------------------------ */

  Array.prototype.forEach.call(document.querySelectorAll("[data-rotator]"), function (rotator) {
    var items = Array.prototype.slice.call(rotator.querySelectorAll("[data-rotator-slide]"));
    var label = rotator.querySelector("[data-rotator-caption]");
    var labels = (rotator.getAttribute("data-rotator-captions") || "").split("|");
    var current = 0;
    var rotatorTimer = null;
    var over = false;
    if (items.length < 2) return;

    function show(index) {
      current = (index + items.length) % items.length;
      items.forEach(function (item, number) {
        item.classList.toggle("is-active", number === current);
      });
      if (label && labels[current]) label.textContent = labels[current];
    }

    function run() {
      if (rotatorTimer) { window.clearInterval(rotatorTimer); rotatorTimer = null; }
      if (over || reduceMotion.matches || document.hidden) return;
      rotatorTimer = window.setInterval(function () { show(current + 1); }, 6000);
    }

    // Mouse only: a tap on a touch screen must not pause the rotation.
    rotator.addEventListener("pointerenter", function (event) { if (event.pointerType === "mouse") { over = true; run(); } });
    rotator.addEventListener("pointerleave", function (event) { if (event.pointerType === "mouse") { over = false; run(); } });
    document.addEventListener("visibilitychange", run);
    if (typeof reduceMotion.addEventListener === "function") reduceMotion.addEventListener("change", run);
    show(0);
    run();
  });

  /* ------------------------------------------------------------------------
     Subtle parallax
     ------------------------------------------------------------------------ */

  var parallaxItems = Array.prototype.slice.call(document.querySelectorAll("[data-parallax]"));
  var parallaxTicking = false;

  function updateParallax() {
    var disabled = reduceMotion.matches || window.innerWidth <= 900;

    parallaxItems.forEach(function (item) {
      if (disabled) {
        item.style.removeProperty("--parallax-y");
        return;
      }

      var rect = item.getBoundingClientRect();
      var viewport = window.innerHeight;
      var progress = (rect.top + rect.height / 2 - viewport / 2) / viewport;
      var shift = Math.max(-1, Math.min(1, progress)) * -18;
      item.style.setProperty("--parallax-y", shift.toFixed(1) + "px");
    });

    parallaxTicking = false;
  }

  function requestParallax() {
    if (parallaxTicking) return;
    parallaxTicking = true;
    window.requestAnimationFrame(updateParallax);
  }

  if (parallaxItems.length) {
    window.addEventListener("scroll", requestParallax, { passive: true });
    window.addEventListener("resize", requestParallax, { passive: true });
    updateParallax();
  }

  /* ------------------------------------------------------------------------
     Current year
     ------------------------------------------------------------------------ */

  var year = document.querySelector("[data-year]");
  if (year) year.textContent = new Date().getFullYear();
})();
