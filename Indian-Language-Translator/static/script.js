(function () {
  const workspace = document.querySelector(".translator-workspace");
  const MAX_CHARS = Number(workspace.dataset.maxChars) || 1000;
  const EMPTY_TEXT = "Translation appears here";

  // Elements
  const htmlEl = document.documentElement;
  const themeToggle = document.getElementById("themeToggle");
  const iconSun = document.getElementById("iconSun");
  const iconMoon = document.getElementById("iconMoon");
  const themeLabel = document.getElementById("themeLabel");
  const configDot = document.getElementById("configDot");
  const headerEngineTag = document.getElementById("headerEngineTag");

  const sourceCard = document.getElementById("sourceCard");
  const targetCard = document.getElementById("targetCard");
  const sourceLang = document.getElementById("sourceLang");
  const targetLang = document.getElementById("targetLang");
  const swapBtn = document.getElementById("swapBtn");

  const sourceText = document.getElementById("sourceText");
  const outputText = document.getElementById("outputText");
  const sourceDirBadge = document.getElementById("sourceDirBadge");
  const targetDirBadge = document.getElementById("targetDirBadge");

  const charCounter = document.getElementById("charCounter");
  const clearBtn = document.getElementById("clearBtn");
  const copyBtn = document.getElementById("copyBtn");
  const iconCopy = document.getElementById("iconCopy");
  const iconCheck = document.getElementById("iconCheck");
  const copyBtnLabel = document.getElementById("copyBtnLabel");

  const engineBadge = document.getElementById("engineBadge");
  const engineBadgeText = document.getElementById("engineBadgeText");
  const loadingOverlay = document.getElementById("loadingOverlay");

  const noticeBanner = document.getElementById("noticeBanner");
  const noticeText = document.getElementById("noticeText");
  const errorBanner = document.getElementById("errorBanner");
  const errorText = document.getElementById("errorText");

  const translateBtn = document.getElementById("translateBtn");
  const btnSpark = document.getElementById("btnSpark");
  const btnSpinner = document.getElementById("btnSpinner");
  const translateBtnLabel = document.getElementById("translateBtnLabel");

  const toast = document.getElementById("toast");
  const toastText = document.getElementById("toastText");

  let currentTranslation = "";
  let swapAngle = 0;
  let isTranslating = false;
  let copyTimer = null;
  let toastTimer = null;

  // --- Theme ---
  function applyTheme(theme) {
    const isLight = theme === "light";
    htmlEl.setAttribute("data-theme", isLight ? "light" : "dark");
    iconSun.hidden = isLight;
    iconMoon.hidden = !isLight;
    themeLabel.textContent = isLight ? "Dark" : "Light";
    themeToggle.setAttribute("aria-pressed", String(isLight));
    themeToggle.setAttribute(
      "aria-label",
      isLight ? "Switch to dark theme" : "Switch to light theme"
    );
  }

  const savedTheme = localStorage.getItem("bhasha-theme");
  applyTheme(savedTheme === "light" ? "light" : "dark");

  themeToggle.addEventListener("click", () => {
    const next = htmlEl.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem("bhasha-theme", next);
  });

  // --- Direction (RTL for Urdu) ---
  function selectedDir(selectEl) {
    const opt = selectEl.options[selectEl.selectedIndex];
    return opt && opt.dataset.dir === "rtl" ? "rtl" : "ltr";
  }

  function updateDirections() {
    const srcDir = selectedDir(sourceLang);
    const tgtDir = selectedDir(targetLang);

    sourceText.setAttribute("dir", srcDir);
    sourceText.style.textAlign = srcDir === "rtl" ? "right" : "left";
    sourceDirBadge.hidden = srcDir !== "rtl";

    outputText.setAttribute("dir", tgtDir);
    outputText.style.textAlign = tgtDir === "rtl" ? "right" : "left";
    targetDirBadge.hidden = tgtDir !== "rtl";
  }

  // --- UI Helpers ---
  function updateCharCounter() {
    const count = sourceText.value.length;
    charCounter.textContent = count + "/" + MAX_CHARS;
    charCounter.classList.toggle("near-limit", count >= 900 && count < MAX_CHARS);
    charCounter.classList.toggle("at-limit", count >= MAX_CHARS);
  }

  function showError(message) {
    errorText.textContent = message;
    errorBanner.hidden = false;
  }

  function clearError() {
    errorText.textContent = "";
    errorBanner.hidden = true;
  }

  function showNotice(message) {
    if (!message) {
      noticeText.textContent = "";
      noticeBanner.hidden = true;
      return;
    }
    noticeText.textContent = message;
    noticeBanner.hidden = false;
  }

  function setEngineBadge(engine) {
    engineBadge.classList.remove("is-gemini", "is-fallback");
    if (engine === "gemini") {
      engineBadgeText.textContent = "Gemini AI";
      engineBadge.classList.add("is-gemini");
      engineBadge.hidden = false;
    } else if (engine === "deep-translator") {
      engineBadgeText.textContent = "Google Translator (Fallback)";
      engineBadge.classList.add("is-fallback");
      engineBadge.hidden = false;
    } else {
      engineBadgeText.textContent = "";
      engineBadge.hidden = true;
    }
  }

  function setOutput(text, engine) {
    currentTranslation = text;
    if (text) {
      outputText.textContent = text;
      outputText.classList.remove("is-empty", "reveal");
      void outputText.offsetWidth;
      outputText.classList.add("reveal");
      copyBtn.disabled = false;
      setEngineBadge(engine);
    } else {
      outputText.textContent = EMPTY_TEXT;
      outputText.classList.add("is-empty");
      outputText.classList.remove("reveal");
      copyBtn.disabled = true;
      setEngineBadge(null);
    }
  }

  function setLoading(loading) {
    isTranslating = loading;
    translateBtn.disabled = loading;
    swapBtn.disabled = loading;
    btnSpark.hidden = loading;
    btnSpinner.hidden = !loading;
    translateBtnLabel.textContent = loading ? "Translating..." : "Translate with AI";
    loadingOverlay.hidden = !loading;
    loadingOverlay.setAttribute("aria-hidden", String(!loading));
  }

  function showToast(message) {
    toastText.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2000);
  }

  function pulseCard(card) {
    card.classList.remove("panel-pulse");
    void card.offsetWidth;
    card.classList.add("panel-pulse");
  }

  // Mark header status dot based on server-rendered readiness text.
  if (headerEngineTag && headerEngineTag.textContent.includes("Ready")) {
    configDot.classList.add("ready");
  }

  // --- Translate Request ---
  async function handleTranslate() {
    if (isTranslating) return;
    clearError();
    showNotice("");

    const text = sourceText.value;
    const source = sourceLang.value;
    const target = targetLang.value;

    if (text.trim() === "") {
      showError("Please enter some text to translate.");
      sourceText.focus();
      return;
    }

    if (text.length > MAX_CHARS) {
      showError("Maximum allowed length is " + MAX_CHARS + " characters.");
      return;
    }

    if (source === target) {
      showError("Please select different source and target languages.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, source, target }),
      });

      let data = null;
      try {
        data = await response.json();
      } catch (_err) {
        data = null;
      }

      if (!response.ok || !data || !data.success) {
        const message =
          (data && data.error) ||
          "Translation service is temporarily unavailable.";
        showError(message);
        return;
      }

      setOutput(data.translated_text, data.engine);
      if (data.notice) {
        showNotice(data.notice);
      }
    } catch (_err) {
      showError(
        "Unable to reach the server. Please check your internet connection and try again."
      );
    } finally {
      setLoading(false);
    }
  }

  // --- Events ---
  translateBtn.addEventListener("click", handleTranslate);

  sourceText.addEventListener("input", () => {
    updateCharCounter();
    if (!errorBanner.hidden) clearError();
  });

  sourceText.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      handleTranslate();
    }
  });

  sourceLang.addEventListener("change", () => {
    updateDirections();
    clearError();
  });

  targetLang.addEventListener("change", () => {
    updateDirections();
    clearError();
  });

  swapBtn.addEventListener("click", () => {
    if (isTranslating) return;
    clearError();
    showNotice("");

    swapAngle += 180;
    swapBtn.style.setProperty("--swap-angle", swapAngle + "deg");

    const prevSource = sourceLang.value;
    sourceLang.value = targetLang.value;
    targetLang.value = prevSource;

    if (currentTranslation) {
      const prevInput = sourceText.value;
      sourceText.value = currentTranslation;
      setOutput(prevInput, null);
      updateCharCounter();
    }

    updateDirections();
    pulseCard(sourceCard);
    pulseCard(targetCard);
  });

  clearBtn.addEventListener("click", () => {
    sourceText.value = "";
    setOutput("", null);
    updateCharCounter();
    clearError();
    showNotice("");
    sourceText.focus();
  });

  copyBtn.addEventListener("click", async () => {
    if (!currentTranslation) return;

    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(currentTranslation);
        copied = true;
      }
    } catch (_err) {
      copied = false;
    }

    if (!copied) {
      try {
        const temp = document.createElement("textarea");
        temp.value = currentTranslation;
        temp.setAttribute("readonly", "");
        temp.style.position = "fixed";
        temp.style.left = "-9999px";
        document.body.appendChild(temp);
        temp.select();
        copied = document.execCommand("copy");
        document.body.removeChild(temp);
      } catch (_err) {
        copied = false;
      }
    }

    if (!copied) {
      showError("Could not copy automatically. Please select and copy the text.");
      return;
    }

    copyBtn.classList.add("copied");
    iconCopy.hidden = true;
    iconCheck.hidden = false;
    copyBtnLabel.textContent = "Copied!";
    showToast("Translation copied!");

    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copyBtn.classList.remove("copied");
      iconCopy.hidden = false;
      iconCheck.hidden = true;
      copyBtnLabel.textContent = "Copy";
    }, 1800);
  });

  // Initial state
  updateDirections();
  updateCharCounter();
})();
